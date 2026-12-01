import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltNormalMap: THREE.DataTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  shoulderGravelMap: THREE.CanvasTexture;
  terrainMap: THREE.CanvasTexture;
  terrainNormalMap: THREE.DataTexture;
  barkMap: THREE.CanvasTexture;
  stoneNoiseMap: THREE.CanvasTexture;
  shopEmissiveMap: THREE.CanvasTexture;
  houseEmissiveMap: THREE.CanvasTexture;
  startLineMap: THREE.CanvasTexture;
  gantryBannerMap: THREE.CanvasTexture;
  boostPadMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  chevronSignMap: THREE.CanvasTexture;
  carbonWeaveMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  brakeRotorMap: THREE.CanvasTexture;
  grilleMeshMap: THREE.CanvasTexture;
  skyDomeMap: THREE.CanvasTexture;
  speedSignMap: THREE.CanvasTexture;
  warningSignMap: THREE.CanvasTexture;
  directionSignMap: THREE.CanvasTexture;
  shopFacadeMap: THREE.CanvasTexture;
  houseFacadeMap: THREE.CanvasTexture;
  garageFacadeMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  woodFenceMap: THREE.CanvasTexture;
  lightPoolMap: THREE.CanvasTexture;
  roadBrandingMap: THREE.CanvasTexture;
  roadInstagramMap: THREE.CanvasTexture;
  roadLinkedinMap: THREE.CanvasTexture;
  roadHiiIkMap: THREE.CanvasTexture;
  highwayMainSignMap: THREE.CanvasTexture;
  highwaySubSignMap: THREE.CanvasTexture;
  tunnelWallMap: THREE.CanvasTexture;
  palmBarkMap: THREE.CanvasTexture;
  mountainMainSignMap: THREE.CanvasTexture;
  mountainSubSignMap: THREE.CanvasTexture;
  coastalMainSignMap: THREE.CanvasTexture;
  coastalSubSignMap: THREE.CanvasTexture;
  instagramBoardMap: THREE.CanvasTexture;
  instagramBannerMap: THREE.CanvasTexture;
  linkedinBoardMap: THREE.CanvasTexture;
  linkedinBannerMap: THREE.CanvasTexture;
  kaifGamesBoardMap: THREE.CanvasTexture;
  kaifGamesBannerMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const created: THREE.Texture[] = [];
  const registerColor = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  };

  // 1. High-Resolution Asphalt Road Surface (1024x2048 multi-tone aggregate, tire polish, paving seams, thermoplastic markings)
  const [asphaltCanvas, actx] = makeCanvas(1024, 2048);
  actx.fillStyle = '#292D34';
  actx.fillRect(0, 0, 1024, 2048);

  // Subtle multi-lane tire-track wear, center crown weathering & outer gutter darkening
  const wearGrad = actx.createLinearGradient(0, 0, 1024, 0);
  wearGrad.addColorStop(0.0, 'rgba(18, 19, 22, 0.58)');
  wearGrad.addColorStop(0.03, 'rgba(54, 52, 48, 0.25)');
  wearGrad.addColorStop(0.09, 'rgba(39, 43, 50, 0.08)');
  wearGrad.addColorStop(0.24, 'rgba(16, 18, 22, 0.36)');
  wearGrad.addColorStop(0.35, 'rgba(42, 46, 54, 0.08)');
  wearGrad.addColorStop(0.49, 'rgba(48, 52, 60, 0.14)');
  wearGrad.addColorStop(0.5, 'rgba(15, 17, 21, 0.35)');
  wearGrad.addColorStop(0.51, 'rgba(48, 52, 60, 0.14)');
  wearGrad.addColorStop(0.65, 'rgba(42, 46, 54, 0.08)');
  wearGrad.addColorStop(0.76, 'rgba(16, 18, 22, 0.36)');
  wearGrad.addColorStop(0.91, 'rgba(39, 43, 50, 0.08)');
  wearGrad.addColorStop(0.97, 'rgba(54, 52, 48, 0.25)');
  wearGrad.addColorStop(1.0, 'rgba(18, 19, 22, 0.58)');
  actx.fillStyle = wearGrad;
  actx.fillRect(0, 0, 1024, 2048);

  // Multi-scale mineral aggregate grain (dark basalt, cool slate, warm quartz grit)
  for (let i = 0; i < 48000; i++) {
    const x = (i * 137 + ((i * 7) % 53)) % 1024;
    const y = (i * 293 + ((i * 19) % 71)) % 2048;
    const kind = i % 7;
    if (kind === 0) {
      const v = 58 + (i % 26);
      actx.fillStyle = `rgb(${v + 4},${v + 2},${v - 2})`;
      actx.fillRect(x, y, 2, 2);
    } else if (kind === 1) {
      const v = 22 + (i % 14);
      actx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
      actx.fillRect(x, y, 2, 2);
    } else {
      const v = 35 + (i % 24);
      actx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      actx.fillRect(x, y, 2, 2);
    }
  }

  // Faint longitudinal paver pass joints & subtle tar-seal hairlines
  actx.strokeStyle = 'rgba(12, 14, 18, 0.45)';
  actx.lineWidth = 2;
  actx.beginPath();
  actx.moveTo(512, 0);
  actx.lineTo(512, 2048);
  actx.moveTo(188, 0);
  actx.bezierCurveTo(194, 512, 182, 1536, 188, 2048);
  actx.moveTo(836, 0);
  actx.bezierCurveTo(830, 512, 842, 1536, 836, 2048);
  actx.stroke();

  // Dusty aggregate grit buildup near very outer curb gutters
  for (let i = 0; i < 2400; i++) {
    const side = i % 2 === 0 ? 0 : 996;
    const x = side + ((i * 17) % 28);
    const y = (i * 131) % 2048;
    const g = 74 + (i % 34);
    actx.fillStyle = `rgba(${g + 6},${g + 3},${g - 5},0.34)`;
    actx.fillRect(x, y, 3, 2);
  }

  // Solid outer thermoplastic white shoulder lines with subtle tire scuffing
  actx.fillStyle = '#E5E7EB';
  actx.fillRect(28, 0, 20, 2048);
  actx.fillRect(976, 0, 20, 2048);

  // Subtle weathered amber inner edge warning stripe
  actx.fillStyle = 'rgba(217, 119, 6, 0.58)';
  actx.fillRect(58, 0, 6, 2048);
  actx.fillRect(960, 0, 6, 2048);

  // Crisp highway dashed center divider (4 balanced dashes per 2048px tile)
  const dashPositions = [76, 588, 1100, 1612];
  for (const dy of dashPositions) {
    actx.fillStyle = 'rgba(15, 17, 22, 0.38)';
    actx.fillRect(502, dy - 2, 20, 292);
    actx.fillStyle = '#ECEFF4';
    actx.fillRect(504, dy, 16, 286);
  }

  // Micro-chipping & asphalt grit bleed over painted lines so markings look genuinely driven on
  for (let i = 0; i < 1600; i++) {
    const y = (i * 197) % 2048;
    const v = 34 + (i % 20);
    actx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.42)`;
    const edgePick = i % 3;
    if (edgePick === 0) actx.fillRect(28 + (i % 20), y, 3, 4);
    else if (edgePick === 1) actx.fillRect(976 + (i % 20), y, 3, 4);
    else actx.fillRect(504 + (i % 16), y, 3, 3);
  }

  const asphaltMap = registerColor(asphaltCanvas, 1, 1);

  // 1b. Asphalt Linear Roughness Map (polished wheel tracks & thermoplastic paint = lower roughness, coarse aggregate = high roughness)
  const [roughCanvas, rctx] = makeCanvas(512, 1024);
  rctx.fillStyle = 'rgb(220, 220, 220)'; // 0.86 base rough aggregate
  rctx.fillRect(0, 0, 512, 1024);

  const roughWear = rctx.createLinearGradient(0, 0, 512, 0);
  roughWear.addColorStop(0.0, 'rgb(235, 235, 235)');
  roughWear.addColorStop(0.11, 'rgb(214, 214, 214)');
  roughWear.addColorStop(0.24, 'rgb(138, 138, 138)'); // Left lane polished tire track (~0.54)
  roughWear.addColorStop(0.37, 'rgb(208, 208, 208)');
  roughWear.addColorStop(0.5, 'rgb(196, 196, 196)');
  roughWear.addColorStop(0.63, 'rgb(208, 208, 208)');
  roughWear.addColorStop(0.76, 'rgb(138, 138, 138)'); // Right lane polished tire track (~0.54)
  roughWear.addColorStop(0.89, 'rgb(214, 214, 214)');
  roughWear.addColorStop(1.0, 'rgb(235, 235, 235)');
  rctx.fillStyle = roughWear;
  rctx.fillRect(0, 0, 512, 1024);

  // Aggregate micro-roughness sparkle
  for (let i = 0; i < 18000; i++) {
    const x = (i * 73 + (i % 23)) % 512;
    const y = (i * 157 + (i % 41)) % 1024;
    const rv = 155 + (i % 80);
    rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Glossy bitumen paver seam & semi-gloss glass-bead thermoplastic paint
  rctx.fillStyle = 'rgb(82, 82, 82)';
  rctx.fillRect(255, 0, 2, 1024);
  rctx.fillStyle = 'rgb(112, 112, 112)';
  rctx.fillRect(14, 0, 10, 1024);
  rctx.fillRect(488, 0, 10, 1024);
  for (const dy of dashPositions) {
    rctx.fillRect(252, dy * 0.5, 8, 143);
  }

  const asphaltRoughnessMap = new THREE.CanvasTexture(roughCanvas);
  asphaltRoughnessMap.wrapS = THREE.RepeatWrapping;
  asphaltRoughnessMap.wrapT = THREE.RepeatWrapping;
  asphaltRoughnessMap.anisotropy = maxAnisotropy;
  asphaltRoughnessMap.needsUpdate = true;
  created.push(asphaltRoughnessMap);

  // 1c. Asphalt Tangent-Space Normal Map (generated from deterministic heightfield for crisp specular grain)
  const nSize = 512;
  const heightField = new Float32Array(nSize * nSize);
  for (let y = 0; y < nSize; y++) {
    for (let x = 0; x < nSize; x++) {
      // Multi-frequency deterministic asphalt aggregate height
      const n1 = Math.sin(x * 0.43 + y * 0.27) * Math.cos(x * 0.31 - y * 0.51);
      const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grain = hash - Math.floor(hash);
      const groove = Math.sin((x / nSize) * Math.PI * 4) * 0.08;
      // Subtle center paving seam depression
      const seam = Math.abs(x - nSize * 0.5) < 2 ? -0.45 : 0;
      heightField[y * nSize + x] = grain * 0.65 + n1 * 0.2 + groove + seam;
    }
  }
  const normalData = new Uint8Array(nSize * nSize * 4);
  const strength = 1.8;
  for (let y = 0; y < nSize; y++) {
    const ym = (y - 1 + nSize) % nSize;
    const yp = (y + 1) % nSize;
    for (let x = 0; x < nSize; x++) {
      const xm = (x - 1 + nSize) % nSize;
      const xp = (x + 1) % nSize;
      const dx = (heightField[y * nSize + xp] - heightField[y * nSize + xm]) * strength;
      const dy = (heightField[yp * nSize + x] - heightField[ym * nSize + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * nSize + x) * 4;
      normalData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }
  const asphaltNormalMap = new THREE.DataTexture(normalData, nSize, nSize, THREE.RGBAFormat);
  asphaltNormalMap.wrapS = THREE.RepeatWrapping;
  asphaltNormalMap.wrapT = THREE.RepeatWrapping;
  asphaltNormalMap.repeat.set(4, 4);
  asphaltNormalMap.generateMipmaps = true;
  asphaltNormalMap.minFilter = THREE.LinearMipmapLinearFilter;
  asphaltNormalMap.magFilter = THREE.LinearFilter;
  asphaltNormalMap.anisotropy = maxAnisotropy;
  asphaltNormalMap.needsUpdate = true;
  created.push(asphaltNormalMap);

  // 2. Asphalt Bump Map (linear space)
  const [bumpCanvas, bctx] = makeCanvas(512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const x = (i * 89) % 512;
    const y = (i * 191) % 512;
    const g = 96 + (i % 64);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.fillRect(x, y, 2, 2);
  }
  const asphaltBump = new THREE.CanvasTexture(bumpCanvas);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.anisotropy = maxAnisotropy;
  asphaltBump.needsUpdate = true;
  created.push(asphaltBump);

  // 3. Weathered Racing & Stone Rumble Curb Texture (stone grit, mortar seams, tire scuffs, inner drainage gutter)
  const [curbCanvas, cctx] = makeCanvas(256, 256);
  cctx.fillStyle = '#B82929';
  cctx.fillRect(0, 0, 256, 128);
  cctx.fillStyle = '#DDDAD2';
  cctx.fillRect(0, 128, 256, 128);
  // Concrete mortar / expansion seams between curb blocks
  cctx.fillStyle = 'rgba(25, 28, 34, 0.55)';
  cctx.fillRect(0, 0, 256, 4);
  cctx.fillRect(0, 126, 256, 5);
  // Inner asphalt gutter shadow & outer concrete bevel
  cctx.fillStyle = 'rgba(18, 20, 24, 0.45)';
  cctx.fillRect(0, 0, 22, 256);
  cctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  cctx.fillRect(22, 0, 8, 256);
  cctx.fillStyle = 'rgba(20, 24, 30, 0.28)';
  cctx.fillRect(236, 0, 20, 256);
  // Subtle rubber tire scuff streaks along the curb lip
  for (let i = 0; i < 24; i++) {
    cctx.fillStyle = `rgba(20, 20, 24, ${0.12 + (i % 4) * 0.05})`;
    cctx.fillRect(14 + (i % 5) * 18, (i * 31) % 240, 18, 14);
  }
  // Weathered aggregate speckle
  for (let i = 0; i < 1600; i++) {
    cctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
    cctx.fillRect((i * 53) % 256, (i * 97) % 256, 3, 3);
  }
  const curbMap = registerColor(curbCanvas, 1, 1);

  // 4. Concrete Sidewalk Slab Texture (expansion joints, curb bevel, subtle speckle)
  const [sidewalkCanvas, swctx] = makeCanvas(256, 512);
  swctx.fillStyle = '#9EA3AA';
  swctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 53) % 256;
    const y = (i * 127) % 512;
    const v = 138 + (i % 34);
    swctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    swctx.fillRect(x, y, 2, 2);
  }
  // Curb edge bevel shading
  swctx.fillStyle = 'rgba(30, 35, 42, 0.35)';
  swctx.fillRect(0, 0, 20, 512);
  swctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  swctx.fillRect(20, 0, 8, 512);
  // Expansion joint grooves every 128px
  swctx.fillStyle = 'rgba(40, 44, 52, 0.55)';
  for (let y = 0; y < 512; y += 128) {
    swctx.fillRect(0, y, 256, 4);
  }
  const sidewalkMap = registerColor(sidewalkCanvas, 1, 1);

  // 4b. Crushed Gravel & Earth Verge Shoulder Texture (transitions sidewalk to terrain)
  const [gravCanvas, gvctx] = makeCanvas(512, 512);
  gvctx.fillStyle = '#B7B2A6';
  gvctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24000; i++) {
    const x = (i * 113 + ((i * 7) % 29)) % 512;
    const y = (i * 179 + ((i * 13) % 37)) % 512;
    const shade = 128 + (i % 86);
    gvctx.fillStyle = `rgb(${shade + 8},${shade + 3},${shade - 6})`;
    gvctx.fillRect(x, y, i % 5 === 0 ? 4 : 2, i % 4 === 0 ? 3 : 2);
  }
  const shoulderGravelMap = registerColor(gravCanvas, 1, 1);

  // 5. Natural Terrain Surface Texture & Tangent-Space Normal Map (tinted by vertexColors)
  const [terrCanvas, tctx] = makeCanvas(512, 512);
  tctx.fillStyle = '#D6DAD0';
  tctx.fillRect(0, 0, 512, 512);
  // Soft organic soil & grass blotches
  for (let i = 0; i < 64; i++) {
    const bx = (i * 173 + 29) % 512;
    const by = (i * 227 + 53) % 512;
    const br = 28 + (i % 5) * 14;
    const g = tctx.createRadialGradient(bx, by, 4, bx, by, br);
    const dark = i % 2 === 0;
    g.addColorStop(0, dark ? 'rgba(130, 134, 118, 0.22)' : 'rgba(235, 238, 224, 0.20)');
    g.addColorStop(1, 'rgba(200, 204, 194, 0)');
    tctx.fillStyle = g;
    tctx.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  for (let i = 0; i < 20000; i++) {
    const x = (i * 97 + ((i * 11) % 31)) % 512;
    const y = (i * 163 + ((i * 17) % 43)) % 512;
    const shade = 178 + (i % 62);
    tctx.fillStyle = `rgb(${shade},${shade + 3},${shade - 5})`;
    tctx.fillRect(x, y, i % 4 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
  }
  const terrainMap = registerColor(terrCanvas, 96, 96);

  // 5b. Terrain Tangent-Space Normal Map (linear space)
  const tNormSize = 256;
  const tHeight = new Float32Array(tNormSize * tNormSize);
  for (let y = 0; y < tNormSize; y++) {
    for (let x = 0; x < tNormSize; x++) {
      const h1 = Math.sin(x * 0.14 + y * 0.09) * Math.cos(x * 0.11 - y * 0.16);
      const h2 = Math.sin(x * 0.42 - y * 0.37) * 0.45;
      const rnd = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const grit = (rnd - Math.floor(rnd)) * 0.5;
      tHeight[y * tNormSize + x] = h1 * 0.65 + h2 + grit;
    }
  }
  const tNormData = new Uint8Array(tNormSize * tNormSize * 4);
  for (let y = 0; y < tNormSize; y++) {
    const ym = (y - 1 + tNormSize) % tNormSize;
    const yp = (y + 1) % tNormSize;
    for (let x = 0; x < tNormSize; x++) {
      const xm = (x - 1 + tNormSize) % tNormSize;
      const xp = (x + 1) % tNormSize;
      const dx = (tHeight[y * tNormSize + xp] - tHeight[y * tNormSize + xm]) * 1.15;
      const dy = (tHeight[yp * tNormSize + x] - tHeight[ym * tNormSize + x]) * 1.15;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const idx = (y * tNormSize + x) * 4;
      tNormData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      tNormData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      tNormData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      tNormData[idx + 3] = 255;
    }
  }
  const terrainNormalMap = new THREE.DataTexture(tNormData, tNormSize, tNormSize, THREE.RGBAFormat);
  terrainNormalMap.wrapS = THREE.RepeatWrapping;
  terrainNormalMap.wrapT = THREE.RepeatWrapping;
  terrainNormalMap.repeat.set(96, 96);
  terrainNormalMap.generateMipmaps = true;
  terrainNormalMap.minFilter = THREE.LinearMipmapLinearFilter;
  terrainNormalMap.magFilter = THREE.LinearFilter;
  terrainNormalMap.anisotropy = maxAnisotropy;
  terrainNormalMap.needsUpdate = true;
  created.push(terrainNormalMap);

  // 5c. Fibrous Tree Bark Texture (neutral warm brown-grey, tinted by material)
  const [barkCanvas, bkctx] = makeCanvas(128, 256);
  bkctx.fillStyle = '#B8A898';
  bkctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 220; i++) {
    const x = (i * 19) % 128;
    const y = (i * 47) % 256;
    const h = 24 + (i % 46);
    bkctx.fillStyle = i % 3 === 0 ? 'rgba(42, 30, 20, 0.35)' : i % 3 === 1 ? 'rgba(235, 224, 210, 0.16)' : 'rgba(65, 48, 34, 0.25)';
    bkctx.fillRect(x, y, 2 + (i % 3), h);
  }
  const barkMap = registerColor(barkCanvas, 2, 3);

  // 5d. Architectural Stucco / Concrete / Weathered Granite Noise Texture
  const [stoneCanvas, stctx] = makeCanvas(256, 256);
  stctx.fillStyle = '#DCDAD4';
  stctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8500; i++) {
    const x = (i * 83 + (i % 19)) % 256;
    const y = (i * 139 + (i % 29)) % 256;
    const v = 175 + (i % 66);
    stctx.fillStyle = `rgb(${v},${v},${v - 3})`;
    stctx.fillRect(x, y, 2, 2);
  }
  const stoneNoiseMap = registerColor(stoneCanvas, 2, 2);

  // 6. Start / Finish Line Checkered Strip
  const [startCanvas, sctx] = makeCanvas(512, 128);
  const cell = 32;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 16; x++) {
      sctx.fillStyle = (x + y) % 2 === 0 ? '#F8FAFC' : '#111827';
      sctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  const startLineMap = registerColor(startCanvas, 1, 1);
  startLineMap.wrapS = THREE.ClampToEdgeWrapping;
  startLineMap.wrapT = THREE.ClampToEdgeWrapping;

  // 7. Gantry Banner Texture
  const [gantryCanvas, gctx] = makeCanvas(1024, 192);
  gctx.fillStyle = '#0F141E';
  gctx.fillRect(0, 0, 1024, 192);
  gctx.fillStyle = '#F59E0B';
  gctx.fillRect(0, 0, 1024, 12);
  gctx.fillRect(0, 180, 1024, 12);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      gctx.fillStyle = (x + y) % 2 === 0 ? '#F8FAFC' : '#1E293B';
      gctx.fillRect(24 + x * 28, 38 + y * 28, 28, 28);
      gctx.fillRect(888 + x * 28, 38 + y * 28, 28, 28);
    }
  }
  gctx.fillStyle = '#F8FAFC';
  gctx.font = 'bold 74px "Chakra Petch", sans-serif';
  gctx.textAlign = 'center';
  gctx.textBaseline = 'middle';
  gctx.fillText('APEX VELOCITY', 512, 98);
  const gantryBannerMap = registerColor(gantryCanvas, 1, 1);
  gantryBannerMap.wrapS = THREE.ClampToEdgeWrapping;
  gantryBannerMap.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Boost Pad Chevron Texture
  const [boostCanvas, bpctx] = makeCanvas(256, 512);
  bpctx.fillStyle = '#0A192F';
  bpctx.fillRect(0, 0, 256, 512);
  bpctx.strokeStyle = '#06B6D4';
  bpctx.lineWidth = 6;
  bpctx.strokeRect(10, 10, 236, 492);
  for (let row = 0; row < 3; row++) {
    const cy = 110 + row * 145;
    bpctx.fillStyle = row === 0 ? '#38BDF8' : row === 1 ? '#06B6D4' : '#F59E0B';
    bpctx.beginPath();
    bpctx.moveTo(128, cy - 52);
    bpctx.lineTo(222, cy + 28);
    bpctx.lineTo(192, cy + 56);
    bpctx.lineTo(128, cy);
    bpctx.lineTo(64, cy + 56);
    bpctx.lineTo(34, cy + 28);
    bpctx.closePath();
    bpctx.fill();
  }
  const boostPadMap = registerColor(boostCanvas, 1, 1);
  boostPadMap.wrapS = THREE.ClampToEdgeWrapping;
  boostPadMap.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Soft Radial Contact Shadow Texture (for grounding cars)
  const [shadowCanvas, shctx] = makeCanvas(256, 256);
  const grad = shctx.createRadialGradient(128, 128, 20, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.5)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 256, 256);
  const contactShadowMap = registerColor(shadowCanvas, 1, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Corner Chevron Warning Sign Texture
  const [signCanvas, sgctx] = makeCanvas(256, 128);
  sgctx.fillStyle = '#111827';
  sgctx.fillRect(0, 0, 256, 128);
  sgctx.fillStyle = '#F59E0B';
  for (let i = 0; i < 3; i++) {
    const ox = 36 + i * 72;
    sgctx.beginPath();
    sgctx.moveTo(ox, 16);
    sgctx.lineTo(ox + 36, 16);
    sgctx.lineTo(ox + 64, 64);
    sgctx.lineTo(ox + 36, 112);
    sgctx.lineTo(ox, 112);
    sgctx.lineTo(ox + 28, 64);
    sgctx.closePath();
    sgctx.fill();
  }
  const chevronSignMap = registerColor(signCanvas, 1, 1);
  chevronSignMap.wrapS = THREE.ClampToEdgeWrapping;
  chevronSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Carbon Fiber Twill Weave Texture
  const [carbonCanvas, cbctx] = makeCanvas(64, 64);
  cbctx.fillStyle = '#14171F';
  cbctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      cbctx.fillStyle = diag ? '#222733' : '#181C24';
      cbctx.fillRect(x, y, 6, 4);
      cbctx.fillStyle = diag ? '#1A1F29' : '#262C3A';
      cbctx.fillRect(x + 2, y + 4, 6, 4);
    }
  }
  const carbonWeaveMap = registerColor(carbonCanvas, 10, 10);

  // 12. Tire Tread & Sidewall Texture
  // 12. Performance Semi-Slick Tire Tread & Sidewall Texture
  const [tireCanvas, trctx] = makeCanvas(256, 256);
  trctx.fillStyle = '#181A20';
  trctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 61) % 256;
    const y = (i * 113) % 256;
    const v = 20 + (i % 13);
    trctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    trctx.fillRect(x, y, 2, 2);
  }
  // Subtle sidewall molding rings (near outer edges of LatheGeometry v)
  trctx.strokeStyle = 'rgba(42, 46, 56, 0.72)';
  trctx.lineWidth = 3;
  trctx.beginPath();
  trctx.moveTo(0, 32);
  trctx.lineTo(256, 32);
  trctx.moveTo(0, 224);
  trctx.lineTo(256, 224);
  trctx.stroke();

  // Deep circumferential rain evacuation grooves across center tread
  trctx.fillStyle = '#090A0D';
  trctx.fillRect(0, 92, 256, 8);
  trctx.fillRect(0, 124, 256, 8);
  trctx.fillRect(0, 156, 256, 8);
  // Directional V-shoulder tread blocks
  trctx.strokeStyle = '#090A0D';
  trctx.lineWidth = 4.5;
  for (let x = 0; x < 256; x += 24) {
    trctx.beginPath();
    trctx.moveTo(x, 54);
    trctx.lineTo(x + 12, 90);
    trctx.moveTo(x + 12, 166);
    trctx.lineTo(x, 202);
    trctx.stroke();
  }
  const tireTreadMap = registerColor(tireCanvas, 5, 1);

  // 13. Cross-Drilled & Slotted Metallic Brake Rotor Texture
  const [rotorCanvas, rtctx] = makeCanvas(256, 256);
  rtctx.fillStyle = '#A8B1BD';
  rtctx.fillRect(0, 0, 256, 256);
  // Inner dark anodized rotor hat
  rtctx.fillStyle = '#1E2430';
  rtctx.beginPath();
  rtctx.arc(128, 128, 46, 0, Math.PI * 2);
  rtctx.fill();
  // Concentric brushed machining grooves
  for (let r = 48; r < 124; r += 3) {
    rtctx.strokeStyle = r % 6 === 0 ? 'rgba(255,255,255,0.26)' : 'rgba(25,35,48,0.2)';
    rtctx.lineWidth = 1.4;
    rtctx.beginPath();
    rtctx.arc(128, 128, r, 0, Math.PI * 2);
    rtctx.stroke();
  }
  // Curved cooling slots + cross-drilled ventilation holes
  rtctx.strokeStyle = '#334155';
  rtctx.lineWidth = 2.4;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    rtctx.beginPath();
    rtctx.moveTo(128 + Math.cos(ang) * 56, 128 + Math.sin(ang) * 56);
    rtctx.lineTo(128 + Math.cos(ang + 0.16) * 118, 128 + Math.sin(ang + 0.16) * 118);
    rtctx.stroke();
  }
  rtctx.fillStyle = '#141B26';
  for (let a = 0; a < 16; a++) {
    const baseAngle = (a / 16) * Math.PI * 2 + 0.19;
    for (let k = 0; k < 3; k++) {
      const rr = 64 + k * 19;
      const ang = baseAngle + k * 0.06;
      rtctx.beginPath();
      rtctx.arc(128 + Math.cos(ang) * rr, 128 + Math.sin(ang) * rr, 2.8, 0, Math.PI * 2);
      rtctx.fill();
    }
  }
  const brakeRotorMap = registerColor(rotorCanvas, 1, 1);
  brakeRotorMap.wrapS = THREE.ClampToEdgeWrapping;
  brakeRotorMap.wrapT = THREE.ClampToEdgeWrapping;

  // 13b. Honeycomb Radiator & Intake Grille Mesh Texture
  const [grilleCanvas, grlCtx] = makeCanvas(256, 128);
  grlCtx.fillStyle = '#07090D';
  grlCtx.fillRect(0, 0, 256, 128);
  grlCtx.strokeStyle = '#252B36';
  grlCtx.lineWidth = 2.4;
  const hexR = 9;
  const hexH = Math.sqrt(3) * hexR;
  for (let row = -1; row < 10; row++) {
    for (let col = -1; col < 20; col++) {
      const cx = col * hexR * 1.5;
      const cy = row * hexH + (col % 2 === 0 ? 0 : hexH * 0.5);
      grlCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        const px = cx + Math.cos(ang) * (hexR - 1);
        const py = cy + Math.sin(ang) * (hexR - 1);
        if (k === 0) grlCtx.moveTo(px, py);
        else grlCtx.lineTo(px, py);
      }
      grlCtx.closePath();
      grlCtx.stroke();
    }
  }
  const grilleMeshMap = registerColor(grilleCanvas, 3, 1);

  // 14. Atmospheric Golden-Hour Daylight Sky Dome Texture with soft cirrus clouds
  const [skyCanvas, skyCtx] = makeCanvas(1024, 512);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 512);
  skyGrad.addColorStop(0.0, '#1D4478'); // Deep alpine zenith blue
  skyGrad.addColorStop(0.32, '#4A82B5'); // Clear mid-sky cerulean
  skyGrad.addColorStop(0.54, '#9FC2D9'); // Soft horizon mist
  skyGrad.addColorStop(0.68, '#E6CDB0'); // Golden-hour atmospheric haze
  skyGrad.addColorStop(1.0, '#D7BE9E');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 1024, 512);

  // Soft wispy cirrus cloud streaks near upper-mid sky
  for (let c = 0; c < 42; c++) {
    const cx = (c * 149) % 1024;
    const cy = 110 + ((c * 53) % 145);
    const rx = 55 + (c % 5) * 28;
    const ry = 8 + (c % 3) * 5;
    const cloudGrad = skyCtx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    cloudGrad.addColorStop(0, 'rgba(255, 248, 238, 0.28)');
    cloudGrad.addColorStop(0.6, 'rgba(255, 240, 224, 0.1)');
    cloudGrad.addColorStop(1, 'rgba(255, 240, 224, 0)');
    skyCtx.fillStyle = cloudGrad;
    skyCtx.save();
    skyCtx.translate(cx, cy);
    skyCtx.scale(1, ry / rx);
    skyCtx.beginPath();
    skyCtx.arc(0, 0, rx, 0, Math.PI * 2);
    skyCtx.fill();
    skyCtx.restore();
  }
  const skyDomeMap = registerColor(skyCanvas, 1, 1);
  skyDomeMap.wrapS = THREE.RepeatWrapping;
  skyDomeMap.wrapT = THREE.ClampToEdgeWrapping;

  // 15. Speed Limit Sign Board (80 km/h)
  const [spdCanvas, spctx] = makeCanvas(256, 256);
  spctx.fillStyle = '#F8FAFC';
  spctx.beginPath();
  spctx.arc(128, 128, 120, 0, Math.PI * 2);
  spctx.fill();
  spctx.strokeStyle = '#DC2626';
  spctx.lineWidth = 24;
  spctx.beginPath();
  spctx.arc(128, 128, 104, 0, Math.PI * 2);
  spctx.stroke();
  spctx.fillStyle = '#0F172A';
  spctx.font = 'bold 104px "Chakra Petch", sans-serif';
  spctx.textAlign = 'center';
  spctx.textBaseline = 'middle';
  spctx.fillText('80', 128, 124);
  spctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  spctx.fillText('KM/H', 128, 184);
  const speedSignMap = registerColor(spdCanvas, 1, 1);
  speedSignMap.wrapS = THREE.ClampToEdgeWrapping;
  speedSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 16. Warning Sign Board (Diamond / Curve Ahead)
  const [warnCanvas, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#F59E0B';
  wctx.fillRect(0, 0, 256, 256);
  wctx.strokeStyle = '#111827';
  wctx.lineWidth = 14;
  wctx.strokeRect(14, 14, 228, 228);
  wctx.strokeStyle = '#111827';
  wctx.lineWidth = 24;
  wctx.lineCap = 'round';
  wctx.lineJoin = 'round';
  wctx.beginPath();
  wctx.moveTo(96, 198);
  wctx.lineTo(96, 134);
  wctx.quadraticCurveTo(96, 86, 156, 68);
  wctx.stroke();
  wctx.fillStyle = '#111827';
  wctx.beginPath();
  wctx.moveTo(182, 60);
  wctx.lineTo(142, 46);
  wctx.lineTo(152, 88);
  wctx.closePath();
  wctx.fill();
  const warningSignMap = registerColor(warnCanvas, 1, 1);
  warningSignMap.wrapS = THREE.ClampToEdgeWrapping;
  warningSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 17. Highway Directional Board
  const [dirCanvas, dctx] = makeCanvas(512, 256);
  dctx.fillStyle = '#065F46';
  dctx.fillRect(0, 0, 512, 256);
  dctx.strokeStyle = '#F8FAFC';
  dctx.lineWidth = 10;
  dctx.strokeRect(14, 14, 484, 228);
  dctx.fillStyle = '#F8FAFC';
  dctx.font = 'bold 46px "Chakra Petch", sans-serif';
  dctx.textAlign = 'left';
  dctx.fillText('VALLEY CIRCUIT', 40, 86);
  dctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
  dctx.fillStyle = '#FDE68A';
  dctx.fillText('COASTAL RIDGE  2 KM', 40, 148);
  dctx.fillStyle = '#F8FAFC';
  dctx.font = 'bold 28px "JetBrains Mono", monospace';
  dctx.fillText('EXIT 04  ↑', 40, 204);
  const directionSignMap = registerColor(dirCanvas, 1, 1);
  directionSignMap.wrapS = THREE.ClampToEdgeWrapping;
  directionSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 18. Roadside Cafe / Mini-Shop Facade Texture + Night Window Emissive Map
  const [shopCanvas, shfCtx] = makeCanvas(512, 256);
  shfCtx.fillStyle = '#E7DEC8';
  shfCtx.fillRect(0, 0, 512, 256);
  // Lower stone wainscot
  shfCtx.fillStyle = '#78716C';
  shfCtx.fillRect(0, 204, 512, 52);
  // Large warm-lit display windows & glass door
  shfCtx.fillStyle = '#1E293B';
  shfCtx.fillRect(36, 92, 168, 112);
  shfCtx.fillRect(308, 92, 168, 112);
  shfCtx.fillRect(222, 92, 68, 164);
  // Warm interior window glow
  shfCtx.fillStyle = '#FCD34D';
  shfCtx.fillRect(46, 102, 148, 92);
  shfCtx.fillRect(318, 102, 148, 92);
  shfCtx.fillStyle = '#FDE68A';
  shfCtx.fillRect(230, 102, 52, 86);
  // Window mullions
  shfCtx.fillStyle = '#1E293B';
  shfCtx.fillRect(116, 92, 8, 112);
  shfCtx.fillRect(388, 92, 8, 112);
  // Fascia signboard strip
  shfCtx.fillStyle = '#991B1B';
  shfCtx.fillRect(20, 24, 472, 46);
  shfCtx.fillStyle = '#FEF3C7';
  shfCtx.font = 'bold 28px "Chakra Petch", sans-serif';
  shfCtx.textAlign = 'center';
  shfCtx.fillText('PIT STOP MARKET & CAFE', 256, 56);
  const shopFacadeMap = registerColor(shopCanvas, 1, 1);
  shopFacadeMap.wrapS = THREE.ClampToEdgeWrapping;
  shopFacadeMap.wrapT = THREE.ClampToEdgeWrapping;

  const [shopEmCanvas, sheCtx] = makeCanvas(512, 256);
  sheCtx.fillStyle = '#000000';
  sheCtx.fillRect(0, 0, 512, 256);
  sheCtx.fillStyle = '#FFCF70';
  sheCtx.fillRect(46, 102, 70, 92);
  sheCtx.fillRect(124, 102, 70, 92);
  sheCtx.fillRect(318, 102, 70, 92);
  sheCtx.fillRect(396, 102, 70, 92);
  sheCtx.fillRect(230, 102, 52, 86);
  sheCtx.fillStyle = '#F59E0B';
  sheCtx.fillRect(26, 28, 460, 38);
  const shopEmissiveMap = registerColor(shopEmCanvas, 1, 1);
  shopEmissiveMap.wrapS = THREE.ClampToEdgeWrapping;
  shopEmissiveMap.wrapT = THREE.ClampToEdgeWrapping;

  // 19. Two-Story Country / Alpine House Facade Texture + Night Window Emissive Map
  const [houseCanvas, hctx] = makeCanvas(512, 384);
  hctx.fillStyle = '#DED6C6';
  hctx.fillRect(0, 0, 512, 384);
  // Stone foundation band
  hctx.fillStyle = '#6B7280';
  hctx.fillRect(0, 338, 512, 46);
  // Wood timber trim bands
  hctx.fillStyle = '#5C4033';
  hctx.fillRect(0, 186, 512, 14);
  // Windows with timber shutters (upper & lower floors)
  const winCoords: Array<[number, number]> = [
    [64, 54],
    [224, 54],
    [384, 54],
    [64, 224],
    [384, 224],
  ];
  for (const [wx, wy] of winCoords) {
    hctx.fillStyle = '#4A3728';
    hctx.fillRect(wx - 16, wy - 4, 88, 86);
    hctx.fillStyle = '#1F2937';
    hctx.fillRect(wx, wy, 56, 78);
    hctx.fillStyle = '#BAE6FD';
    hctx.fillRect(wx + 6, wy + 6, 20, 30);
    hctx.fillRect(wx + 30, wy + 6, 20, 30);
    hctx.fillStyle = '#FDE68A';
    hctx.fillRect(wx + 6, wy + 42, 20, 30);
    hctx.fillRect(wx + 30, wy + 42, 20, 30);
  }
  // Wooden front door
  hctx.fillStyle = '#5C3A21';
  hctx.fillRect(222, 232, 68, 152);
  hctx.fillStyle = '#D97706';
  hctx.fillRect(276, 304, 8, 12);
  const houseFacadeMap = registerColor(houseCanvas, 1, 1);
  houseFacadeMap.wrapS = THREE.ClampToEdgeWrapping;
  houseFacadeMap.wrapT = THREE.ClampToEdgeWrapping;

  const [houseEmCanvas, hheCtx] = makeCanvas(512, 384);
  hheCtx.fillStyle = '#000000';
  hheCtx.fillRect(0, 0, 512, 384);
  for (let wi = 0; wi < winCoords.length; wi++) {
    // Leave one window unlit for organic realism
    if (wi === 1) continue;
    const [wx, wy] = winCoords[wi];
    hheCtx.fillStyle = '#FCD34D';
    hheCtx.fillRect(wx + 6, wy + 6, 20, 30);
    hheCtx.fillRect(wx + 30, wy + 6, 20, 30);
    hheCtx.fillRect(wx + 6, wy + 42, 20, 30);
    hheCtx.fillRect(wx + 30, wy + 42, 20, 30);
  }
  const houseEmissiveMap = registerColor(houseEmCanvas, 1, 1);
  houseEmissiveMap.wrapS = THREE.ClampToEdgeWrapping;
  houseEmissiveMap.wrapT = THREE.ClampToEdgeWrapping;

  // 20. Service Garage / Station Facade Texture
  const [garCanvas, grctx] = makeCanvas(512, 256);
  grctx.fillStyle = '#CBD5E1';
  grctx.fillRect(0, 0, 512, 256);
  grctx.fillStyle = '#B91C1C';
  grctx.fillRect(0, 0, 512, 38);
  grctx.fillStyle = '#F59E0B';
  grctx.fillRect(0, 38, 512, 10);
  // Twin roll-up garage bay doors
  for (const bx of [36, 268]) {
    grctx.fillStyle = '#334155';
    grctx.fillRect(bx, 76, 208, 180);
    grctx.fillStyle = '#475569';
    for (let y = 86; y < 250; y += 22) {
      grctx.fillRect(bx + 6, y, 196, 14);
    }
  }
  const garageFacadeMap = registerColor(garCanvas, 1, 1);
  garageFacadeMap.wrapS = THREE.ClampToEdgeWrapping;
  garageFacadeMap.wrapT = THREE.ClampToEdgeWrapping;

  // 21. Roof Terracotta / Slate Tile Texture
  const [roofCanvas, rfctx] = makeCanvas(256, 256);
  rfctx.fillStyle = '#7C3F2C';
  rfctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    rfctx.fillStyle = row % 2 === 0 ? '#8B4A35' : '#6E3625';
    rfctx.fillRect(0, y, 256, 14);
    rfctx.fillStyle = 'rgba(0,0,0,0.22)';
    rfctx.fillRect(0, y + 14, 256, 2);
  }
  const roofTileMap = registerColor(roofCanvas, 3, 3);

  // 22. Weathered Wood Fence Texture
  const [woodCanvas, wdctx] = makeCanvas(128, 128);
  wdctx.fillStyle = '#785A3C';
  wdctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 40; i++) {
    wdctx.fillStyle = i % 2 === 0 ? 'rgba(40,25,12,0.18)' : 'rgba(210,180,140,0.1)';
    wdctx.fillRect(0, i * 3.2, 128, 2);
  }
  const woodFenceMap = registerColor(woodCanvas, 2, 1);

  // 23. Radial Warm Streetlight Glow Pool Texture
  const [poolCanvas, plctx] = makeCanvas(256, 256);
  const pGrad = plctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  pGrad.addColorStop(0.0, 'rgba(255, 236, 179, 0.95)');
  pGrad.addColorStop(0.28, 'rgba(251, 191, 90, 0.58)');
  pGrad.addColorStop(0.65, 'rgba(245, 158, 66, 0.18)');
  pGrad.addColorStop(1.0, 'rgba(245, 158, 66, 0.0)');
  plctx.fillStyle = pGrad;
  plctx.fillRect(0, 0, 256, 256);
  const lightPoolMap = registerColor(poolCanvas, 1, 1);
  lightPoolMap.wrapS = THREE.ClampToEdgeWrapping;
  lightPoolMap.wrapT = THREE.ClampToEdgeWrapping;

  // Common asphalt paint surface integration helper (subtle tire sheen & fine aggregate grain without eroding text contrast)
  const applyRoadWeathering = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    // Subtle dual wheel-path rubber sheen across the lane
    const tireTrackCenters = [w * 0.30, w * 0.70];
    for (const tx of tireTrackCenters) {
      const tGrad = ctx.createLinearGradient(tx - 85, 0, tx + 85, 0);
      tGrad.addColorStop(0.0, 'rgba(15, 23, 42, 0.0)');
      tGrad.addColorStop(0.5, 'rgba(15, 23, 42, 0.14)');
      tGrad.addColorStop(1.0, 'rgba(15, 23, 42, 0.0)');
      ctx.fillStyle = tGrad;
      ctx.fillRect(tx - 85, 0, 170, h);
    }
    // Fine asphalt micro-grit variation baked lightly into paint film
    for (let i = 0; i < 6500; i++) {
      const px = (i * 173 + (i % 37)) % w;
      const py = (i * 313 + (i % 53)) % h;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(30, 41, 59, 0.10)' : 'rgba(255, 255, 255, 0.07)';
      ctx.fillRect(px, py, 2, 3);
    }
    ctx.restore();

    // Very light outer-aggregate micro-pores (keeps typography razor-sharp at 250+ km/h)
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4200; i++) {
      const px = (i * 139 + ((i * 11) % 41)) % w;
      const py = (i * 251 + ((i * 17) % 67)) % h;
      const alpha = 0.05 + ((i * 7) % 5) * 0.018;
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(2)})`;
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.restore();
  };

  // Helper to paint crisp high-contrast circuit panel frame
  const drawCircuitPanelFrame = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    bgStyle: string | CanvasGradient,
    accentStyle: string | CanvasGradient,
  ) => {
    ctx.clearRect(0, 0, w, h);

    // Painted base deck inside single lane
    ctx.fillStyle = bgStyle;
    ctx.beginPath();
    ctx.roundRect(28, 36, w - 56, h - 72, 28);
    ctx.fill();

    // Crisp outer white racing circuit border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.roundRect(36, 44, w - 72, h - 88, 22);
    ctx.stroke();

    // Inner accent keyline
    ctx.strokeStyle = accentStyle;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(58, 66, w - 116, h - 132, 14);
    ctx.stroke();

    // Top & bottom high-visibility racing end bars
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.fillRect(74, 82, w - 148, 12);
    ctx.fillRect(74, h - 94, w - 148, 12);
  };

  // 24a. Thermoplastic Road Paint: Instagram ("FOLLOW ON INSTAGRAM @kaifa1i")
  const [rIgCanvas, rigCtx] = makeCanvas(1024, 2048);
  const igBgGrad = rigCtx.createLinearGradient(0, 40, 1024, 2008);
  igBgGrad.addColorStop(0.0, 'rgba(64, 93, 230, 0.95)');
  igBgGrad.addColorStop(0.32, 'rgba(131, 58, 180, 0.95)');
  igBgGrad.addColorStop(0.65, 'rgba(225, 48, 108, 0.96)');
  igBgGrad.addColorStop(1.0, 'rgba(245, 96, 64, 0.95)');

  drawCircuitPanelFrame(rigCtx, 1024, 2048, igBgGrad, 'rgba(254, 240, 138, 0.90)');

  // Dark contrast header band behind FOLLOW ON INSTAGRAM
  rigCtx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  rigCtx.fillRect(62, 770, 900, 390);
  rigCtx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  rigCtx.fillRect(62, 770, 900, 10);
  rigCtx.fillRect(62, 1150, 900, 10);

  // Official Instagram Camera Logo centered in upper section (proportioned for driving perspective)
  const igIconGrad = rigCtx.createLinearGradient(292, 140, 732, 710);
  igIconGrad.addColorStop(0.0, '#FCAF45');
  igIconGrad.addColorStop(0.35, '#FD1D1D');
  igIconGrad.addColorStop(0.7, '#E1306C');
  igIconGrad.addColorStop(1.0, '#5851DB');

  rigCtx.fillStyle = igIconGrad;
  rigCtx.beginPath();
  rigCtx.roundRect(292, 145, 440, 560, 110);
  rigCtx.fill();

  rigCtx.strokeStyle = '#FFFFFF';
  rigCtx.lineWidth = 30;
  rigCtx.beginPath();
  rigCtx.roundRect(334, 198, 356, 454, 86);
  rigCtx.stroke();

  rigCtx.save();
  rigCtx.translate(512, 425);
  rigCtx.scale(1, 1.28);
  rigCtx.strokeStyle = '#FFFFFF';
  rigCtx.lineWidth = 26;
  rigCtx.beginPath();
  rigCtx.arc(0, 0, 94, 0, Math.PI * 2);
  rigCtx.stroke();

  rigCtx.fillStyle = '#FFFFFF';
  rigCtx.beginPath();
  rigCtx.arc(112, -112, 23, 0, Math.PI * 2);
  rigCtx.fill();
  rigCtx.restore();

  // Middle band typography: FOLLOW ON INSTAGRAM
  rigCtx.save();
  rigCtx.translate(512, 965);
  rigCtx.scale(1, 1.85);
  rigCtx.textAlign = 'center';
  rigCtx.textBaseline = 'middle';
  rigCtx.font = '900 66px "Plus Jakarta Sans", sans-serif';
  rigCtx.fillStyle = '#FFFFFF';
  rigCtx.fillText('FOLLOW ON INSTAGRAM', 0, 0);
  rigCtx.restore();

  // Lower band massive handle: @kaifa1i
  rigCtx.save();
  rigCtx.translate(512, 1555);
  rigCtx.scale(1, 2.05);
  rigCtx.textAlign = 'center';
  rigCtx.textBaseline = 'middle';
  rigCtx.font = '900 176px "Chakra Petch", sans-serif';
  rigCtx.lineJoin = 'round';
  rigCtx.lineWidth = 14;
  rigCtx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  rigCtx.strokeText('@kaifa1i', 0, 0);
  rigCtx.fillStyle = '#FFFFFF';
  rigCtx.fillText('@kaifa1i', 0, 0);
  rigCtx.restore();

  applyRoadWeathering(rigCtx, 1024, 2048);

  const roadInstagramMap = registerColor(rIgCanvas, 1, 1);
  roadInstagramMap.wrapS = THREE.ClampToEdgeWrapping;
  roadInstagramMap.wrapT = THREE.ClampToEdgeWrapping;

  // 24b. Thermoplastic Road Paint: LinkedIn ("CONNECT ON LINKEDIN kaifa1i")
  const [rLiCanvas, rliCtx] = makeCanvas(1024, 2048);
  const liBgGrad = rliCtx.createLinearGradient(0, 40, 0, 2008);
  liBgGrad.addColorStop(0.0, 'rgba(10, 102, 194, 0.96)');
  liBgGrad.addColorStop(0.5, 'rgba(8, 86, 166, 0.96)');
  liBgGrad.addColorStop(1.0, 'rgba(5, 65, 130, 0.96)');

  drawCircuitPanelFrame(rliCtx, 1024, 2048, liBgGrad, 'rgba(147, 197, 253, 0.90)');

  // Deep navy contrast band behind CONNECT ON LINKEDIN
  rliCtx.fillStyle = 'rgba(10, 25, 58, 0.90)';
  rliCtx.fillRect(62, 770, 900, 390);
  rliCtx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  rliCtx.fillRect(62, 770, 900, 10);
  rliCtx.fillRect(62, 1150, 900, 10);

  // Official LinkedIn 'in' rounded square emblem centered in upper section
  rliCtx.fillStyle = '#0A66C2';
  rliCtx.beginPath();
  rliCtx.roundRect(292, 145, 440, 560, 90);
  rliCtx.fill();
  rliCtx.strokeStyle = '#FFFFFF';
  rliCtx.lineWidth = 24;
  rliCtx.stroke();

  rliCtx.save();
  rliCtx.translate(512, 425);
  rliCtx.scale(1, 1.28);
  rliCtx.fillStyle = '#FFFFFF';
  // Dot of 'i'
  rliCtx.beginPath();
  rliCtx.arc(-96, -96, 32, 0, Math.PI * 2);
  rliCtx.fill();
  // Stem of 'i'
  rliCtx.fillRect(-124, -40, 56, 178);
  // Left stem of 'n'
  rliCtx.fillRect(-20, -40, 56, 178);
  // Arch of 'n'
  rliCtx.beginPath();
  rliCtx.moveTo(36, 16);
  rliCtx.quadraticCurveTo(96, -54, 150, 14);
  rliCtx.lineTo(150, 138);
  rliCtx.lineTo(94, 138);
  rliCtx.lineTo(94, 34);
  rliCtx.quadraticCurveTo(74, -4, 36, 36);
  rliCtx.closePath();
  rliCtx.fill();
  rliCtx.restore();

  // Middle band typography: CONNECT ON LINKEDIN
  rliCtx.save();
  rliCtx.translate(512, 965);
  rliCtx.scale(1, 1.85);
  rliCtx.textAlign = 'center';
  rliCtx.textBaseline = 'middle';
  rliCtx.font = '900 66px "Plus Jakarta Sans", sans-serif';
  rliCtx.fillStyle = '#FFFFFF';
  rliCtx.fillText('CONNECT ON LINKEDIN', 0, 0);
  rliCtx.restore();

  // Lower band massive profile name: kaifa1i
  rliCtx.save();
  rliCtx.translate(512, 1555);
  rliCtx.scale(1, 2.05);
  rliCtx.textAlign = 'center';
  rliCtx.textBaseline = 'middle';
  rliCtx.font = '900 192px "Chakra Petch", sans-serif';
  rliCtx.lineJoin = 'round';
  rliCtx.lineWidth = 14;
  rliCtx.strokeStyle = 'rgba(4, 28, 64, 0.88)';
  rliCtx.strokeText('kaifa1i', 0, 0);
  rliCtx.fillStyle = '#FFFFFF';
  rliCtx.fillText('kaifa1i', 0, 0);
  rliCtx.restore();

  applyRoadWeathering(rliCtx, 1024, 2048);

  const roadLinkedinMap = registerColor(rLiCanvas, 1, 1);
  roadLinkedinMap.wrapS = THREE.ClampToEdgeWrapping;
  roadLinkedinMap.wrapT = THREE.ClampToEdgeWrapping;

  // 24c. Thermoplastic Road Paint: Special Road Text ("HII IK")
  const [rHiCanvas, rhiCtx] = makeCanvas(1024, 2048);
  const hiBgGrad = rhiCtx.createLinearGradient(0, 40, 0, 2008);
  hiBgGrad.addColorStop(0.0, 'rgba(15, 23, 42, 0.95)');
  hiBgGrad.addColorStop(0.5, 'rgba(12, 34, 68, 0.96)');
  hiBgGrad.addColorStop(1.0, 'rgba(15, 23, 42, 0.95)');

  drawCircuitPanelFrame(rhiCtx, 1024, 2048, hiBgGrad, 'rgba(56, 189, 248, 0.95)');

  const drawVerticalChevron = (ctx: CanvasRenderingContext2D, cx: number, cy: number, col: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -105);
    ctx.lineTo(310, 25);
    ctx.lineTo(310, 98);
    ctx.lineTo(0, -32);
    ctx.lineTo(-310, 98);
    ctx.lineTo(-310, 25);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawVerticalChevron(rhiCtx, 512, 235, '#38BDF8');
  drawVerticalChevron(rhiCtx, 512, 385, 'rgba(255, 255, 255, 0.90)');
  drawVerticalChevron(rhiCtx, 512, 1665, 'rgba(255, 255, 255, 0.90)');
  drawVerticalChevron(rhiCtx, 512, 1815, '#38BDF8');

  // Exact text "HII IK" only, monumental vertical scale for instant high-speed legibility
  rhiCtx.save();
  rhiCtx.translate(512, 1024);
  rhiCtx.scale(1, 2.35);
  rhiCtx.textAlign = 'center';
  rhiCtx.textBaseline = 'middle';
  rhiCtx.font = '900 228px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
  rhiCtx.lineJoin = 'round';
  rhiCtx.lineWidth = 16;
  rhiCtx.strokeStyle = '#0284C7';
  rhiCtx.strokeText('HII IK', 0, 0);
  rhiCtx.fillStyle = '#FFFFFF';
  rhiCtx.fillText('HII IK', 0, 0);
  rhiCtx.restore();

  applyRoadWeathering(rhiCtx, 1024, 2048);

  const roadHiiIkMap = registerColor(rHiCanvas, 1, 1);
  roadHiiIkMap.wrapS = THREE.ClampToEdgeWrapping;
  roadHiiIkMap.wrapT = THREE.ClampToEdgeWrapping;

  // Keep roadBrandingMap alias for backward-compatible references
  const roadBrandingMap = roadInstagramMap;

  // Helper to render crisp reflective highway sign sheeting + rounded white border + corner bolts
  const drawHighwayBase = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pad: number,
    radius: number,
    lineW: number,
  ) => {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.0, '#076344');
    bgGrad.addColorStop(0.5, '#055439');
    bgGrad.addColorStop(1.0, '#04432E');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle reflective sheeting horizontal micro-grain & gentle light falloff
    for (let i = 0; i < 2400; i++) {
      const px = (i * 151 + (i % 29)) % w;
      const py = (i * 97 + (i % 19)) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(px, py, 2, 2);
    }

    // Subtle vertical panel seam lines (authentic multi-panel extruded aluminum highway sign planks)
    ctx.strokeStyle = 'rgba(0, 22, 14, 0.22)';
    ctx.lineWidth = 2;
    for (let sx = Math.round(w / 4); sx < w; sx += Math.round(w / 4)) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }

    // Outer reflective white border with rounded corners
    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);
    ctx.stroke();

    // Subtle steel mounting rivets along border corners & mid-spans
    ctx.fillStyle = '#CBD5E1';
    const rivetPts = [
      [pad + 18, pad + 18],
      [w - pad - 18, pad + 18],
      [pad + 18, h - pad - 18],
      [w - pad - 18, h - pad - 18],
      [w * 0.5, pad + 14],
      [w * 0.5, h - pad - 14],
    ];
    for (const [rx, ry] of rivetPts) {
      ctx.beginPath();
      ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // 25. Flagship Large Main Overhead Highway Signboard ("MADE BY KAIF")
  const [hwMainCanvas, hwmCtx] = makeCanvas(1024, 320);
  drawHighwayBase(hwmCtx, 1024, 320, 14, 18, 9);

  // Subtle amber route badge on left & right of header strip
  hwmCtx.fillStyle = '#F59E0B';
  hwmCtx.beginPath();
  hwmCtx.roundRect(44, 34, 96, 44, 8);
  hwmCtx.fill();
  hwmCtx.fillStyle = '#0F172A';
  hwmCtx.font = 'bold 26px "Chakra Petch", sans-serif';
  hwmCtx.textAlign = 'center';
  hwmCtx.textBaseline = 'middle';
  hwmCtx.fillText('RTE 01', 92, 57);

  hwmCtx.fillStyle = '#D1FAE5';
  hwmCtx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  hwmCtx.fillText('APEX EXPRESSWAY  •  KAIF GAMES', 536, 56);

  // Thin crisp horizontal separator rule
  hwmCtx.fillStyle = 'rgba(241, 245, 249, 0.35)';
  hwmCtx.fillRect(46, 90, 932, 3);

  // Hero highway bold white typography: MADE BY KAIF
  hwmCtx.fillStyle = '#FFFFFF';
  hwmCtx.font = '800 104px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
  hwmCtx.textAlign = 'center';
  hwmCtx.textBaseline = 'middle';
  hwmCtx.fillText('MADE BY KAIF', 512, 174);

  // Authentic downward highway lane-control arrows & corridor legend
  hwmCtx.fillStyle = '#E2E8F0';
  hwmCtx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  hwmCtx.fillText('VALLEY CIRCUIT  —  ALL LANES OPEN', 512, 266);

  const drawDownArrow = (ctx: CanvasRenderingContext2D, cx: number, cy: number) => {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(cx - 7, cy - 22);
    ctx.lineTo(cx + 7, cy - 22);
    ctx.lineTo(cx + 7, cy + 2);
    ctx.lineTo(cx + 18, cy + 2);
    ctx.lineTo(cx, cy + 22);
    ctx.lineTo(cx - 18, cy + 2);
    ctx.lineTo(cx - 7, cy + 2);
    ctx.closePath();
    ctx.fill();
  };
  drawDownArrow(hwmCtx, 130, 262);
  drawDownArrow(hwmCtx, 894, 262);

  const highwayMainSignMap = registerColor(hwMainCanvas, 1, 1);
  highwayMainSignMap.wrapS = THREE.ClampToEdgeWrapping;
  highwayMainSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 26. Secondary Overhead Cantilever Highway Signboard ("MADE BY KAIF")
  const [hwSubCanvas, hwsCtx] = makeCanvas(768, 256);
  drawHighwayBase(hwsCtx, 768, 256, 12, 15, 8);

  hwsCtx.fillStyle = '#F59E0B';
  hwsCtx.beginPath();
  hwsCtx.roundRect(38, 28, 128, 36, 7);
  hwsCtx.fill();
  hwsCtx.fillStyle = '#0F172A';
  hwsCtx.font = 'bold 21px "Chakra Petch", sans-serif';
  hwsCtx.textAlign = 'center';
  hwsCtx.textBaseline = 'middle';
  hwsCtx.fillText('KAIF GAMES', 102, 47);

  hwsCtx.fillStyle = '#D1FAE5';
  hwsCtx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  hwsCtx.textAlign = 'right';
  hwsCtx.fillText('VALLEY HIGHWAY  ↑', 728, 47);

  hwsCtx.fillStyle = '#FFFFFF';
  hwsCtx.font = '800 84px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
  hwsCtx.textAlign = 'center';
  hwsCtx.textBaseline = 'middle';
  hwsCtx.fillText('MADE BY KAIF', 384, 142);

  hwsCtx.fillStyle = '#E2E8F0';
  hwsCtx.font = 'bold 22px "JetBrains Mono", monospace';
  hwsCtx.fillText('SPEED ZONE  •  KEEP LANE', 384, 210);
  drawDownArrow(hwsCtx, 92, 206);
  drawDownArrow(hwsCtx, 676, 206);

  const highwaySubSignMap = registerColor(hwSubCanvas, 1, 1);
  highwaySubSignMap.wrapS = THREE.ClampToEdgeWrapping;
  highwaySubSignMap.wrapT = THREE.ClampToEdgeWrapping;

  // 27. Mountain Tunnel Concrete Lining Wall Texture (ceramic lower safety band + arched concrete panels)
  const [tunCanvas, tuctx] = makeCanvas(512, 512);
  tuctx.fillStyle = '#525862';
  tuctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    tuctx.fillStyle = row % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    tuctx.fillRect(0, y, 512, 62);
    tuctx.fillStyle = 'rgba(18,22,28,0.42)';
    tuctx.fillRect(0, y + 62, 512, 2);
  }
  for (let col = 0; col < 4; col++) {
    tuctx.fillRect(col * 128, 0, 2, 512);
  }
  // Subtle soot/exhaust weathering near upper crown & lower safety stripes
  const sootGrad = tuctx.createLinearGradient(0, 0, 0, 512);
  sootGrad.addColorStop(0, 'rgba(12,14,18,0.45)');
  sootGrad.addColorStop(0.55, 'rgba(20,24,30,0.05)');
  sootGrad.addColorStop(1, 'rgba(15,18,22,0.38)');
  tuctx.fillStyle = sootGrad;
  tuctx.fillRect(0, 0, 512, 512);
  // Lower white/amber safety wall tile band
  tuctx.fillStyle = '#CBD5E1';
  tuctx.fillRect(0, 405, 512, 74);
  tuctx.fillStyle = '#D97706';
  tuctx.fillRect(0, 412, 512, 10);
  const tunnelWallMap = registerColor(tunCanvas, 10, 1);

  // 28. Ringed Coconut Palm Bark Texture
  const [palmCanvas, pctx] = makeCanvas(128, 256);
  pctx.fillStyle = '#7A624B';
  pctx.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 16) {
    pctx.fillStyle = '#5B4635';
    pctx.fillRect(0, y, 128, 5);
    pctx.fillStyle = '#92785E';
    pctx.fillRect(0, y + 5, 128, 3);
  }
  const palmBarkMap = registerColor(palmCanvas, 1, 5);

  // Helper to build map-branded highway signboards ("MADE BY KAIF")
  const makeMainSign = (routeCode: string, topHeader: string, bottomLegend: string): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(1024, 320);
    drawHighwayBase(ctx, 1024, 320, 14, 18, 9);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(44, 34, 96, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 26px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(routeCode, 92, 57);

    ctx.fillStyle = '#D1FAE5';
    ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(topHeader, 536, 56);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.fillRect(46, 90, 932, 3);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 104px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MADE BY KAIF', 512, 174);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(bottomLegend, 512, 266);
    drawDownArrow(ctx, 130, 262);
    drawDownArrow(ctx, 894, 262);

    const tex = registerColor(c, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const makeSubSign = (headerRight: string, footer: string): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(768, 256);
    drawHighwayBase(ctx, 768, 256, 12, 15, 8);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(38, 28, 128, 36, 7);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 21px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KAIF GAMES', 102, 47);

    ctx.fillStyle = '#D1FAE5';
    ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(headerRight, 728, 47);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 84px "Chakra Petch", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MADE BY KAIF', 384, 142);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText(footer, 384, 210);
    drawDownArrow(ctx, 92, 206);
    drawDownArrow(ctx, 676, 206);

    const tex = registerColor(c, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  const mountainMainSignMap = makeMainSign(
    'RTE 02',
    'ALPINE RIDGE  •  KAIF GAMES',
    'MOUNTAIN VALLEY  —  VIADUCT & TUNNEL',
  );
  const mountainSubSignMap = makeSubSign('MOUNTAIN PASS  ↑', 'TUNNEL & GORGE AHEAD');

  const coastalMainSignMap = makeMainSign(
    'RTE 03',
    'PACIFIC BLVD  •  KAIF GAMES',
    'COASTAL HIGHWAY  —  OCEANFRONT ROUTE',
  );
  const coastalSubSignMap = makeSubSign('OCEAN HIGHWAY  ↑', 'BEACHFRONT CORRIDOR');

  // 29. Official Instagram Trackside Billboard ("FOLLOW ON INSTAGRAM @kaifa1i")
  const [instaCanvas, igCtx] = makeCanvas(1024, 512);
  const igGrad = igCtx.createLinearGradient(0, 0, 1024, 512);
  igGrad.addColorStop(0.0, '#405DE6');
  igGrad.addColorStop(0.18, '#5851DB');
  igGrad.addColorStop(0.38, '#833AB4');
  igGrad.addColorStop(0.58, '#C13584');
  igGrad.addColorStop(0.74, '#E1306C');
  igGrad.addColorStop(0.88, '#FD1D1D');
  igGrad.addColorStop(1.0, '#F56040');
  igCtx.fillStyle = igGrad;
  igCtx.fillRect(0, 0, 1024, 512);

  const igRadial = igCtx.createRadialGradient(160, 480, 20, 160, 480, 450);
  igRadial.addColorStop(0, 'rgba(255, 220, 128, 0.7)');
  igRadial.addColorStop(0.45, 'rgba(247, 119, 55, 0.5)');
  igRadial.addColorStop(1, 'rgba(247, 119, 55, 0)');
  igCtx.fillStyle = igRadial;
  igCtx.fillRect(0, 0, 1024, 512);

  drawHighwayBase(igCtx, 1024, 512, 16, 20, 12);

  // Official Instagram Camera Logo at left
  igCtx.strokeStyle = '#FFFFFF';
  igCtx.lineWidth = 14;
  igCtx.beginPath();
  igCtx.roundRect(85, 166, 180, 180, 46);
  igCtx.stroke();
  igCtx.beginPath();
  igCtx.arc(175, 256, 46, 0, Math.PI * 2);
  igCtx.stroke();
  igCtx.fillStyle = '#FFFFFF';
  igCtx.beginPath();
  igCtx.arc(228, 204, 11, 0, Math.PI * 2);
  igCtx.fill();

  // Category badge
  igCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  igCtx.beginPath();
  igCtx.roundRect(310, 68, 330, 44, 22);
  igCtx.fill();
  igCtx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  igCtx.lineWidth = 2;
  igCtx.stroke();
  igCtx.fillStyle = '#FFFFFF';
  igCtx.font = 'bold 20px "Chakra Petch", sans-serif';
  igCtx.textAlign = 'center';
  igCtx.textBaseline = 'middle';
  igCtx.fillText('★  OFFICIAL TRACK SPONSOR', 475, 90);

  // Title: FOLLOW ON INSTAGRAM
  igCtx.textAlign = 'left';
  igCtx.fillStyle = '#FFFFFF';
  igCtx.font = '800 46px "Plus Jakarta Sans", sans-serif';
  igCtx.fillText('FOLLOW ON INSTAGRAM', 310, 164);

  // Main Handle: @kaifa1i
  igCtx.font = '900 84px "Chakra Petch", sans-serif';
  igCtx.fillText('@kaifa1i', 310, 260);

  // Action Pill + URL
  igCtx.fillStyle = '#FFFFFF';
  igCtx.beginPath();
  igCtx.roundRect(310, 318, 190, 52, 26);
  igCtx.fill();
  igCtx.fillStyle = '#C13584';
  igCtx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  igCtx.textAlign = 'center';
  igCtx.fillText('+ FOLLOW', 405, 344);

  igCtx.textAlign = 'left';
  igCtx.fillStyle = '#FFFFFF';
  igCtx.font = '600 28px "JetBrains Mono", monospace';
  igCtx.fillText('instagram.com/kaifa1i', 525, 345);

  igCtx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  igCtx.fillRect(50, 410, 924, 2);
  igCtx.fillStyle = '#FFE4E6';
  igCtx.font = 'bold 22px "Chakra Petch", sans-serif';
  igCtx.textAlign = 'center';
  igCtx.fillText('APEX VELOCITY MOTORSPORT CHAMPIONSHIP  •  KAIF GAMES  •  @kaifa1i', 512, 455);

  const instagramBoardMap = registerColor(instaCanvas, 1, 1);
  instagramBoardMap.wrapS = THREE.ClampToEdgeWrapping;
  instagramBoardMap.wrapT = THREE.ClampToEdgeWrapping;

  // 30. Instagram Wide Trackside Banner (1024 x 256)
  const [igBanCanvas, igbCtx] = makeCanvas(1024, 256);
  const igbGrad = igbCtx.createLinearGradient(0, 0, 1024, 256);
  igbGrad.addColorStop(0, '#405DE6');
  igbGrad.addColorStop(0.35, '#833AB4');
  igbGrad.addColorStop(0.7, '#E1306C');
  igbGrad.addColorStop(1, '#F56040');
  igbCtx.fillStyle = igbGrad;
  igbCtx.fillRect(0, 0, 1024, 256);
  drawHighwayBase(igbCtx, 1024, 256, 10, 14, 8);

  igbCtx.strokeStyle = '#FFFFFF';
  igbCtx.lineWidth = 10;
  igbCtx.beginPath();
  igbCtx.roundRect(50, 48, 160, 160, 38);
  igbCtx.stroke();
  igbCtx.beginPath();
  igbCtx.arc(130, 128, 40, 0, Math.PI * 2);
  igbCtx.stroke();
  igbCtx.fillStyle = '#FFFFFF';
  igbCtx.beginPath();
  igbCtx.arc(176, 82, 9, 0, Math.PI * 2);
  igbCtx.fill();

  igbCtx.fillStyle = '#FDE68A';
  igbCtx.font = 'bold 24px "Chakra Petch", sans-serif';
  igbCtx.textAlign = 'left';
  igbCtx.textBaseline = 'middle';
  igbCtx.fillText('FOLLOW ON INSTAGRAM', 245, 75);

  igbCtx.fillStyle = '#FFFFFF';
  igbCtx.font = '900 66px "Chakra Petch", sans-serif';
  igbCtx.fillText('@kaifa1i', 245, 142);

  igbCtx.fillStyle = '#E2E8F0';
  igbCtx.font = 'bold 22px "JetBrains Mono", monospace';
  igbCtx.fillText('instagram.com/kaifa1i  •  KAIF GAMES', 245, 204);

  igbCtx.fillStyle = '#FFFFFF';
  igbCtx.beginPath();
  igbCtx.roundRect(830, 96, 148, 54, 27);
  igbCtx.fill();
  igbCtx.fillStyle = '#C13584';
  igbCtx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  igbCtx.textAlign = 'center';
  igbCtx.fillText('+ FOLLOW', 904, 123);

  const instagramBannerMap = registerColor(igBanCanvas, 1, 1);
  instagramBannerMap.wrapS = THREE.ClampToEdgeWrapping;
  instagramBannerMap.wrapT = THREE.ClampToEdgeWrapping;

  // 31. Official LinkedIn Trackside Billboard ("CONNECT ON LINKEDIN kaifa1i")
  const [liCanvas, liCtx] = makeCanvas(1024, 512);
  const liGrad = liCtx.createLinearGradient(0, 0, 1024, 512);
  liGrad.addColorStop(0.0, '#0A66C2');
  liGrad.addColorStop(0.5, '#004182');
  liGrad.addColorStop(1.0, '#002046');
  liCtx.fillStyle = liGrad;
  liCtx.fillRect(0, 0, 1024, 512);

  liCtx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  liCtx.lineWidth = 1.5;
  for (let x = 0; x <= 1024; x += 64) {
    liCtx.beginPath();
    liCtx.moveTo(x, 0);
    liCtx.lineTo(x, 512);
    liCtx.stroke();
  }
  for (let y = 0; y <= 512; y += 64) {
    liCtx.beginPath();
    liCtx.moveTo(0, y);
    liCtx.lineTo(1024, y);
    liCtx.stroke();
  }

  drawHighwayBase(liCtx, 1024, 512, 16, 20, 12);

  liCtx.fillStyle = '#0A66C2';
  liCtx.beginPath();
  liCtx.roundRect(85, 166, 180, 180, 36);
  liCtx.fill();
  liCtx.strokeStyle = '#FFFFFF';
  liCtx.lineWidth = 5;
  liCtx.stroke();

  liCtx.fillStyle = '#FFFFFF';
  liCtx.beginPath();
  liCtx.arc(136, 218, 12, 0, Math.PI * 2);
  liCtx.fill();
  liCtx.fillRect(125, 240, 22, 68);
  liCtx.fillRect(166, 240, 22, 68);
  liCtx.beginPath();
  liCtx.moveTo(188, 260);
  liCtx.quadraticCurveTo(210, 238, 230, 260);
  liCtx.lineTo(230, 308);
  liCtx.lineTo(208, 308);
  liCtx.lineTo(208, 268);
  liCtx.quadraticCurveTo(200, 256, 188, 268);
  liCtx.closePath();
  liCtx.fill();

  liCtx.fillStyle = 'rgba(10, 102, 194, 0.45)';
  liCtx.beginPath();
  liCtx.roundRect(310, 68, 330, 44, 22);
  liCtx.fill();
  liCtx.strokeStyle = 'rgba(147, 197, 253, 0.6)';
  liCtx.lineWidth = 2;
  liCtx.stroke();
  liCtx.fillStyle = '#93C5FD';
  liCtx.font = 'bold 20px "Chakra Petch", sans-serif';
  liCtx.textAlign = 'center';
  liCtx.textBaseline = 'middle';
  liCtx.fillText('✦  PROFESSIONAL NETWORK', 475, 90);

  liCtx.textAlign = 'left';
  liCtx.fillStyle = '#FFFFFF';
  liCtx.font = '800 46px "Plus Jakarta Sans", sans-serif';
  liCtx.fillText('CONNECT ON LINKEDIN', 310, 164);

  liCtx.font = '900 84px "Chakra Petch", sans-serif';
  liCtx.fillText('kaifa1i', 310, 260);

  liCtx.fillStyle = '#0A66C2';
  liCtx.beginPath();
  liCtx.roundRect(310, 318, 200, 52, 26);
  liCtx.fill();
  liCtx.strokeStyle = '#93C5FD';
  liCtx.lineWidth = 2;
  liCtx.stroke();
  liCtx.fillStyle = '#FFFFFF';
  liCtx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  liCtx.textAlign = 'center';
  liCtx.fillText('+ CONNECT', 410, 344);

  liCtx.textAlign = 'left';
  liCtx.fillStyle = '#93C5FD';
  liCtx.font = '600 28px "JetBrains Mono", monospace';
  liCtx.fillText('linkedin.com/in/kaifa1i', 535, 345);

  liCtx.fillStyle = 'rgba(147, 197, 253, 0.3)';
  liCtx.fillRect(50, 410, 924, 2);
  liCtx.fillStyle = '#BFDBFE';
  liCtx.font = 'bold 22px "Chakra Petch", sans-serif';
  liCtx.textAlign = 'center';
  liCtx.fillText('LEAD GAME DEVELOPER  •  MD KAIF ALI  •  KAIF GAMES', 512, 455);

  const linkedinBoardMap = registerColor(liCanvas, 1, 1);
  linkedinBoardMap.wrapS = THREE.ClampToEdgeWrapping;
  linkedinBoardMap.wrapT = THREE.ClampToEdgeWrapping;

  // 32. LinkedIn Wide Trackside Banner (1024 x 256)
  const [liBanCanvas, libCtx] = makeCanvas(1024, 256);
  const libGrad = libCtx.createLinearGradient(0, 0, 1024, 256);
  libGrad.addColorStop(0, '#0A66C2');
  libGrad.addColorStop(0.5, '#004182');
  libGrad.addColorStop(1, '#002046');
  libCtx.fillStyle = libGrad;
  libCtx.fillRect(0, 0, 1024, 256);
  drawHighwayBase(libCtx, 1024, 256, 10, 14, 8);

  libCtx.fillStyle = '#0A66C2';
  libCtx.beginPath();
  libCtx.roundRect(50, 48, 160, 160, 32);
  libCtx.fill();
  libCtx.strokeStyle = '#FFFFFF';
  libCtx.lineWidth = 4;
  libCtx.stroke();
  libCtx.fillStyle = '#FFFFFF';
  libCtx.beginPath();
  libCtx.arc(95, 96, 10, 0, Math.PI * 2);
  libCtx.fill();
  libCtx.fillRect(86, 114, 18, 54);
  libCtx.fillRect(120, 114, 18, 54);
  libCtx.beginPath();
  libCtx.moveTo(138, 130);
  libCtx.quadraticCurveTo(156, 112, 172, 130);
  libCtx.lineTo(172, 168);
  libCtx.lineTo(154, 168);
  libCtx.lineTo(154, 136);
  libCtx.quadraticCurveTo(148, 126, 138, 136);
  libCtx.closePath();
  libCtx.fill();

  libCtx.fillStyle = '#93C5FD';
  libCtx.font = 'bold 24px "Chakra Petch", sans-serif';
  libCtx.textAlign = 'left';
  libCtx.textBaseline = 'middle';
  libCtx.fillText('CONNECT ON LINKEDIN', 245, 75);

  libCtx.fillStyle = '#FFFFFF';
  libCtx.font = '900 66px "Chakra Petch", sans-serif';
  libCtx.fillText('kaifa1i', 245, 142);

  libCtx.fillStyle = '#93C5FD';
  libCtx.font = 'bold 22px "JetBrains Mono", monospace';
  libCtx.fillText('linkedin.com/in/kaifa1i  •  KAIF GAMES', 245, 204);

  libCtx.fillStyle = '#0A66C2';
  libCtx.beginPath();
  libCtx.roundRect(820, 96, 158, 54, 27);
  libCtx.fill();
  libCtx.strokeStyle = '#93C5FD';
  libCtx.lineWidth = 2;
  libCtx.stroke();
  libCtx.fillStyle = '#FFFFFF';
  libCtx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  libCtx.textAlign = 'center';
  libCtx.fillText('+ CONNECT', 899, 123);

  const linkedinBannerMap = registerColor(liBanCanvas, 1, 1);
  linkedinBannerMap.wrapS = THREE.ClampToEdgeWrapping;
  linkedinBannerMap.wrapT = THREE.ClampToEdgeWrapping;

  // 33. Official KAIF GAMES Trackside Billboard ("KAIF GAMES - RACE BEYOND LIMITS")
  const [kgCanvas, kgCtx] = makeCanvas(1024, 512);
  const kgGrad = kgCtx.createLinearGradient(0, 0, 1024, 512);
  kgGrad.addColorStop(0.0, '#090D16');
  kgGrad.addColorStop(0.5, '#1E293B');
  kgGrad.addColorStop(1.0, '#090D16');
  kgCtx.fillStyle = kgGrad;
  kgCtx.fillRect(0, 0, 1024, 512);

  kgCtx.fillStyle = '#F59E0B';
  kgCtx.beginPath();
  kgCtx.moveTo(0, 0);
  kgCtx.lineTo(160, 0);
  kgCtx.lineTo(0, 160);
  kgCtx.closePath();
  kgCtx.fill();

  kgCtx.beginPath();
  kgCtx.moveTo(1024, 512);
  kgCtx.lineTo(864, 512);
  kgCtx.lineTo(1024, 352);
  kgCtx.closePath();
  kgCtx.fill();

  drawHighwayBase(kgCtx, 1024, 512, 16, 20, 12);

  // Hexagonal shield with "K"
  kgCtx.fillStyle = '#F59E0B';
  kgCtx.beginPath();
  kgCtx.moveTo(175, 170);
  kgCtx.lineTo(255, 212);
  kgCtx.lineTo(255, 300);
  kgCtx.lineTo(175, 342);
  kgCtx.lineTo(95, 300);
  kgCtx.lineTo(95, 212);
  kgCtx.closePath();
  kgCtx.fill();

  kgCtx.fillStyle = '#0F172A';
  kgCtx.beginPath();
  kgCtx.moveTo(175, 178);
  kgCtx.lineTo(247, 216);
  kgCtx.lineTo(247, 296);
  kgCtx.lineTo(175, 334);
  kgCtx.lineTo(103, 296);
  kgCtx.lineTo(103, 216);
  kgCtx.closePath();
  kgCtx.fill();

  kgCtx.fillStyle = '#FBBF24';
  kgCtx.font = '900 105px "Chakra Petch", sans-serif';
  kgCtx.textAlign = 'center';
  kgCtx.textBaseline = 'middle';
  kgCtx.fillText('K', 175, 256);

  kgCtx.fillStyle = 'rgba(245, 158, 11, 0.2)';
  kgCtx.beginPath();
  kgCtx.roundRect(310, 68, 370, 44, 22);
  kgCtx.fill();
  kgCtx.strokeStyle = '#F59E0B';
  kgCtx.lineWidth = 2;
  kgCtx.stroke();
  kgCtx.fillStyle = '#FBBF24';
  kgCtx.font = 'bold 20px "Chakra Petch", sans-serif';
  kgCtx.fillText('⚡  TITLE CHAMPIONSHIP SPONSOR', 495, 90);

  kgCtx.textAlign = 'left';
  kgCtx.fillStyle = '#E2E8F0';
  kgCtx.font = '700 38px "Plus Jakarta Sans", sans-serif';
  kgCtx.fillText('APEX VELOCITY GRAND PRIX', 310, 164);

  kgCtx.fillStyle = '#F59E0B';
  kgCtx.font = '900 92px "Chakra Petch", sans-serif';
  kgCtx.fillText('KAIF GAMES', 310, 258);

  kgCtx.fillStyle = '#FFFFFF';
  kgCtx.font = '800 30px "Chakra Petch", sans-serif';
  kgCtx.fillText('RACE BEYOND LIMITS', 310, 332);

  kgCtx.fillStyle = '#94A3B8';
  kgCtx.font = 'bold 24px "JetBrains Mono", monospace';
  kgCtx.fillText('ENGINEERED BY KAIF  •  MOTORSPORT RACING', 310, 372);

  kgCtx.fillStyle = 'rgba(245, 158, 11, 0.35)';
  kgCtx.fillRect(50, 410, 924, 2);
  kgCtx.fillStyle = '#FDE68A';
  kgCtx.font = 'bold 22px "Chakra Petch", sans-serif';
  kgCtx.textAlign = 'center';
  kgCtx.fillText('DEVELOPED BY KAIF  •  INSTAGRAM: @kaifa1i  •  LINKEDIN: kaifa1i', 512, 455);

  const kaifGamesBoardMap = registerColor(kgCanvas, 1, 1);
  kaifGamesBoardMap.wrapS = THREE.ClampToEdgeWrapping;
  kaifGamesBoardMap.wrapT = THREE.ClampToEdgeWrapping;

  // 34. KAIF GAMES Wide Trackside Banner (1024 x 256)
  const [kgBanCanvas, kgbCtx] = makeCanvas(1024, 256);
  const kgbGrad = kgbCtx.createLinearGradient(0, 0, 1024, 256);
  kgbGrad.addColorStop(0, '#090D16');
  kgbGrad.addColorStop(0.5, '#1E293B');
  kgbGrad.addColorStop(1, '#090D16');
  kgbCtx.fillStyle = kgbGrad;
  kgbCtx.fillRect(0, 0, 1024, 256);

  const chCell = 24;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 3; x++) {
      kgbCtx.fillStyle = (x + y) % 2 === 0 ? '#F59E0B' : '#0F172A';
      kgbCtx.fillRect(20 + x * chCell, 40 + y * chCell, chCell, chCell);
      kgbCtx.fillRect(930 + x * chCell, 40 + y * chCell, chCell, chCell);
    }
  }
  drawHighwayBase(kgbCtx, 1024, 256, 10, 14, 8);

  kgbCtx.fillStyle = '#F59E0B';
  kgbCtx.beginPath();
  kgbCtx.roundRect(115, 52, 90, 152, 18);
  kgbCtx.fill();
  kgbCtx.fillStyle = '#0F172A';
  kgbCtx.font = '900 80px "Chakra Petch", sans-serif';
  kgbCtx.textAlign = 'center';
  kgbCtx.textBaseline = 'middle';
  kgbCtx.fillText('K', 160, 128);

  kgbCtx.textAlign = 'left';
  kgbCtx.fillStyle = '#FDE68A';
  kgbCtx.font = 'bold 24px "Chakra Petch", sans-serif';
  kgbCtx.fillText('OFFICIAL MOTORSPORT SPONSOR', 240, 75);

  kgbCtx.fillStyle = '#FFFFFF';
  kgbCtx.font = '900 66px "Chakra Petch", sans-serif';
  kgbCtx.fillText('KAIF GAMES', 240, 142);

  kgbCtx.fillStyle = '#CBD5E1';
  kgbCtx.font = 'bold 22px "JetBrains Mono", monospace';
  kgbCtx.fillText('APEX VELOCITY  •  INSTAGRAM @kaifa1i  •  LINKEDIN kaifa1i', 240, 204);

  const kaifGamesBannerMap = registerColor(kgBanCanvas, 1, 1);
  kaifGamesBannerMap.wrapS = THREE.ClampToEdgeWrapping;
  kaifGamesBannerMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphaltMap,
    asphaltNormalMap,
    asphaltRoughnessMap,
    asphaltBump,
    curbMap,
    sidewalkMap,
    shoulderGravelMap,
    terrainMap,
    terrainNormalMap,
    barkMap,
    stoneNoiseMap,
    shopEmissiveMap,
    houseEmissiveMap,
    startLineMap,
    gantryBannerMap,
    boostPadMap,
    contactShadowMap,
    chevronSignMap,
    carbonWeaveMap,
    tireTreadMap,
    brakeRotorMap,
    grilleMeshMap,
    skyDomeMap,
    speedSignMap,
    warningSignMap,
    directionSignMap,
    shopFacadeMap,
    houseFacadeMap,
    garageFacadeMap,
    roofTileMap,
    woodFenceMap,
    lightPoolMap,
    roadBrandingMap,
    roadInstagramMap,
    roadLinkedinMap,
    roadHiiIkMap,
    highwayMainSignMap,
    highwaySubSignMap,
    tunnelWallMap,
    palmBarkMap,
    mountainMainSignMap,
    mountainSubSignMap,
    coastalMainSignMap,
    coastalSubSignMap,
    instagramBoardMap,
    instagramBannerMap,
    linkedinBoardMap,
    linkedinBannerMap,
    kaifGamesBoardMap,
    kaifGamesBannerMap,
    dispose: () => {
      for (const tex of created) {
        tex.dispose();
      }
    },
  };
}
