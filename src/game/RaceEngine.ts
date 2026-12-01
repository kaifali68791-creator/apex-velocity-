import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RaceAudioEngine } from './audio';
import { buildCarModel, CarModelRig } from './carModel';
import { ParticlePool, TireSmokePool } from './particles';
import { SkidMarkSystem } from './skidMarks';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import { BuiltTrack, buildRaceTrack } from './track';
import {
  AtmosphereConfig,
  CAR_PRESETS,
  CameraMode,
  CarPreset,
  GameMode,
  GamePhase,
  HudTelemetry,
  MapId,
  RaceStanding,
  TouchInputState,
} from './types';

interface RacerAgent {
  id: string;
  name: string;
  carName: string;
  isPlayer: boolean;
  preset: CarPreset;
  rig: CarModelRig;
  pos: THREE.Vector3;
  velX: number;
  velZ: number;
  heading: number; // radians, 0 = +Z, atan2(x, z)
  steerAngle: number;
  wheelSpin: number;
  sampleIndex: number;
  trackDistance: number;
  lateralOffset: number;
  // Lap & race tracking
  hasCrossedStart: boolean;
  lap: number; // 1..TOTAL_LAPS once started
  sectorsMask: number; // bitmask 1 | 2 | 4
  lapStartMs: number;
  bestLapMs: number | null;
  totalTimeMs: number | null;
  finished: boolean;
  totalProgress: number;
  // Drift & Boost
  isDrifting: boolean;
  driftDir: number;
  driftCharge: number; // 0..100
  driftDuration: number;
  hardBrakeTimer: number;
  smokeCooldown: number;
  nitro: number; // 0..100
  boostTimer: number;
  boostPadCooldown: number;
  // Suspension & dynamic animation state (visual chassis sprung mass)
  suspHeave: number;
  suspHeaveVel: number;
  prevTrackY: number;
  prevTrackSlope: number;
  prevForwardSpeed: number;
  bumpPhase: number;
  // AI params
  aiLaneTarget: number;
  aiSkill: number;
  aiLaneTimer: number;
}

const TOTAL_LAPS = 3;
const CAMERA_MODES: CameraMode[] = ['chase', 'far', 'hood'];

// Pre-allocated math helpers (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _stdCamPos = new THREE.Vector3();
const _stdLookTarget = new THREE.Vector3();
const _orbitCamPos = new THREE.Vector3();
const _orbitLookTarget = new THREE.Vector3();

const _sunDirVec = new THREE.Vector3(0.58, 0.68, -0.44).normalize();
const _daySunDir = new THREE.Vector3(0.58, 0.68, -0.44).normalize();
const _sunsetSunDir = new THREE.Vector3(0.84, 0.16, -0.52).normalize();
const _nightMoonDir = new THREE.Vector3(-0.52, 0.56, 0.64).normalize();

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _colC = new THREE.Color();

// Atmosphere color presets
const _daySunCol = new THREE.Color(0xfff3d9);
const _sunsetSunCol = new THREE.Color(0xff9648);
const _nightMoonCol = new THREE.Color(0x9cbcff);
const _rainSunTint = new THREE.Color(0xb8c7d9);

const _dayHemiSky = new THREE.Color(0x8dc5f7);
const _sunsetHemiSky = new THREE.Color(0xe99576);
const _nightHemiSky = new THREE.Color(0x1d3054);

const _dayHemiGround = new THREE.Color(0x4b533b);
const _sunsetHemiGround = new THREE.Color(0x3c2c29);
const _nightHemiGround = new THREE.Color(0x0c111b);

const _dayRimCol = new THREE.Color(0xa4c9f2);
const _sunsetRimCol = new THREE.Color(0x887bc9);
const _nightRimCol = new THREE.Color(0x4568a3);

const _dayZenith = new THREE.Color(0x1d62b2);
const _sunsetZenith = new THREE.Color(0x1e254d);
const _nightZenith = new THREE.Color(0x040711);

const _dayMidSky = new THREE.Color(0x5fa2e0);
const _sunsetMidSky = new THREE.Color(0x9a4c5b);
const _nightMidSky = new THREE.Color(0x0a1428);

const _dayHorizon = new THREE.Color(0xcde2f5);
const _sunsetHorizon = new THREE.Color(0xf49d64);
const _nightHorizon = new THREE.Color(0x17243e);

const _rainSkyHorizon = new THREE.Color(0x69798c);
const _rainSunsetHorizon = new THREE.Color(0x74585c);
const _rainNightHorizon = new THREE.Color(0x0d1424);

const _dayCloudLit = new THREE.Color(0xffffff);
const _sunsetCloudLit = new THREE.Color(0xffc99e);
const _nightCloudLit = new THREE.Color(0x314568);
const _rainCloudLit = new THREE.Color(0x8b98a8);

const _dayCloudShade = new THREE.Color(0xb5cce0);
const _sunsetCloudShade = new THREE.Color(0x69455e);
const _nightCloudShade = new THREE.Color(0x101829);
const _rainCloudShade = new THREE.Color(0x475363);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export class RaceEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (hud: HudTelemetry) => void;
  private readonly isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private fogExp2!: THREE.FogExp2;
  private textures!: ProceduralTextureSet;
  private track!: BuiltTrack;
  private particles!: ParticlePool;
  private tireSmoke!: TireSmokePool;
  private skidMarks!: SkidMarkSystem;
  private skyDome!: THREE.Mesh;
  private skyUniforms!: {
    uSunDir: { value: THREE.Vector3 };
    uZenithColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uCloudLitColor: { value: THREE.Color };
    uCloudShadeColor: { value: THREE.Color };
    uStarIntensity: { value: number };
    uMoonIntensity: { value: number };
    uOvercast: { value: number };
    uTime: { value: number };
  };
  private streetPointLights: THREE.PointLight[] = [];
  private readonly nearestStreetIndices = [0, 0, 0, 0, 0];
  private readonly nearestStreetDistSq = [0, 0, 0, 0, 0];
  private playerHeadlight!: THREE.SpotLight;
  private rainLines!: THREE.LineSegments;
  private rainMat!: THREE.LineBasicMaterial;
  private rainPositions!: Float32Array;
  private rainOffsets!: Float32Array;
  private rainCount = 0;

  private atmosphere: AtmosphereConfig = { timeOfDay: 'daylight', rain: false };
  private dayWeight = 1;
  private sunsetWeight = 0;
  private nightWeight = 0;
  private rainFactor = 0;
  private headlightFactor = 0;
  private atmoTimeSec = 0;

  private envRT: THREE.WebGLRenderTarget | null = null;

  public readonly audio = new RaceAudioEngine();

  private racers: RacerAgent[] = [];
  private selectedPreset: CarPreset = CAR_PRESETS[0];

  private phase: GamePhase = 'title';
  private mode: GameMode = 'race';
  private currentMapId: MapId = 'valley';
  private cameraMode: CameraMode = 'chase';
  private orbit360Enabled = false;
  private orbitYawTarget = 0;
  private orbitYawCurrent = 0;
  private orbitBlend = 0;

  private raceElapsedMs = 0;
  private simTimeSec = 0;
  private freeDriveDistanceMeters = 0;
  private countdownTimer = 3.2;
  private lastCountdownInt = 4;
  private lapBanner: string | null = null;
  private lapBannerTimer = 0;

  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private hudEmitAccum = 0;
  private titleCamAngle = 0;

  // Input states (separated continuous held vs edge actions)
  private keysHeld = new Set<string>();
  private touchInput: TouchInputState = {
    left: false,
    right: false,
    throttle: false,
    brake: false,
    drift: false,
    nitro: false,
  };

  private frameId = 0;
  private lastFrameTime = performance.now();
  private disposed = false;

  // Bound event listeners
  private readonly handleResizeBound: () => void;
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleBlurBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudTelemetry) => void,
    initialOptions?: {
      preset?: CarPreset;
      mapId?: MapId;
      atmosphere?: AtmosphereConfig;
      muted?: boolean;
    },
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    if (initialOptions?.preset) {
      this.selectedPreset = initialOptions.preset;
    }
    if (initialOptions?.mapId) {
      this.currentMapId = initialOptions.mapId;
    }
    if (initialOptions?.atmosphere) {
      this.atmosphere = { ...initialOptions.atmosphere };
    }
    if (typeof initialOptions?.muted === 'boolean') {
      this.audio.setMuted(initialOptions.muted);
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleBlurBound = this.onWindowBlur.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
    };

    this.initScene();
    this.spawnRacers(this.selectedPreset);
    this.resetGridPositions(true);
    this.updateAtmosphere(0, true);

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);

    this.emitHud();
    this.lastFrameTime = performance.now();
    this.scheduleNextTick();
  }

  private initScene(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const horizonColor = 0xc7dff0;
    this.scene.background = new THREE.Color(horizonColor);
    this.fogExp2 = new THREE.FogExp2(horizonColor, 0.00112);
    this.scene.fog = this.fogExp2;

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.3, 1650);

    // Studio environment map for realistic car clearcoat, chrome & wet road puddle reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Procedural textures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Dynamic Atmospheric Sky Dome Shader (Daylight, Golden Sunset, Starry Night, Rain Overcast Clouds)
    this.skyUniforms = {
      uSunDir: { value: _sunDirVec.clone() },
      uZenithColor: { value: _dayZenith.clone() },
      uMidColor: { value: _dayMidSky.clone() },
      uHorizonColor: { value: _dayHorizon.clone() },
      uSunColor: { value: _daySunCol.clone() },
      uCloudLitColor: { value: _dayCloudLit.clone() },
      uCloudShadeColor: { value: _dayCloudShade.clone() },
      uStarIntensity: { value: 0.0 },
      uMoonIntensity: { value: 0.0 },
      uOvercast: { value: 0.0 },
      uTime: { value: 0.0 },
    };

    const skyGeo = new THREE.SphereGeometry(980, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uZenithColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uCloudLitColor;
        uniform vec3 uCloudShadeColor;
        uniform float uStarIntensity;
        uniform float uMoonIntensity;
        uniform float uOvercast;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm3(vec2 p) {
          float v = 0.0;
          v += 0.55 * noise2(p);
          v += 0.30 * noise2(p * 2.13 + vec2(11.7, 5.3));
          v += 0.15 * noise2(p * 4.29 + vec2(3.1, 17.9));
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Multi-band sky gradient
          vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          sky = mix(sky, uZenithColor, smoothstep(0.22, 0.92, h));

          // Sun / Moon atmospheric scattering & disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float clearFactor = 1.0 - uOvercast * 0.78;
          float mieHalo = pow(sunDot, 7.0) * 0.28 + pow(sunDot, 48.0) * 0.45;
          sky += uSunColor * mieHalo * clearFactor * (1.0 - uMoonIntensity * 0.72);

          float sunDisc = smoothstep(0.9990, 0.9996, sunDot) * (1.0 - uMoonIntensity) * clearFactor;
          float moonDisc = smoothstep(0.99935, 0.9997, sunDot) * uMoonIntensity * clearFactor;
          sky += uSunColor * (sunDisc * 2.2 + moonDisc * 1.4);

          // Procedural drifting clouds in upper dome
          if (dir.y > 0.015) {
            vec2 cloudUv = dir.xz / (max(0.14, dir.y) + 0.14) * 1.35 + vec2(uTime * 0.0085, uTime * 0.0045);
            float cn = fbm3(cloudUv);
            float covThresh = mix(0.56, 0.28, uOvercast);
            float cloudMask = smoothstep(covThresh, covThresh + 0.28, cn);
            float horizonFade = smoothstep(0.015, 0.20, dir.y);
            float lightBias = clamp(0.35 + 0.65 * pow(sunDot, 2.0) - uOvercast * 0.25, 0.0, 1.0);
            vec3 cloudCol = mix(uCloudShadeColor, uCloudLitColor, lightBias);
            sky = mix(sky, cloudCol, cloudMask * horizonFade * mix(0.52, 0.86, uOvercast));
          }

          // Twinkling starfield at night
          if (uStarIntensity > 0.01 && dir.y > 0.04) {
            vec2 starUv = (dir.xz / (dir.y + 0.35)) * 120.0;
            vec2 starCell = floor(starUv);
            vec2 starF = fract(starUv) - 0.5;
            float rnd = hash21(starCell);
            if (rnd > 0.972) {
              float dist = length(starF);
              float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + rnd * 90.0);
              float star = smoothstep(0.24, 0.02, dist) * twinkle;
              sky += vec3(0.85, 0.91, 1.0) * star * uStarIntensity * smoothstep(0.04, 0.28, dir.y) * (1.0 - uOvercast * 0.88);
            }
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    // 3-Point Natural Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x8dc5f7, 0x4b533b, 1.05);
    this.scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(0xfff3d9, 2.85);
    sun.position.set(120, 130, -80);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    sun.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 420;
    const d = 88;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.00045;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 2.4;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    this.rimLight = new THREE.DirectionalLight(0xa4c9f2, 0.55);
    this.rimLight.position.set(-140, 75, 110);
    this.scene.add(this.rimLight);

    // Pooled 5-Light Streetlight Illumination Rig (zero runtime light creation)
    for (let i = 0; i < 5; i++) {
      const pl = new THREE.PointLight(0xffc573, 0, 34, 1.65);
      pl.castShadow = false;
      this.scene.add(pl);
      this.streetPointLights.push(pl);
    }

    // Player Car Forward Headlight SpotLight (no shadow map for high FPS)
    this.playerHeadlight = new THREE.SpotLight(0xfff4e0, 0, 74, Math.PI * 0.24, 0.55, 1.3);
    this.playerHeadlight.castShadow = false;
    this.scene.add(this.playerHeadlight);
    this.scene.add(this.playerHeadlight.target);

    // Track & Particle Pool
    this.track = buildRaceTrack(this.textures, !this.isSoftwareGl, this.currentMapId);
    this.scene.add(this.track.group);

    this.skidMarks = new SkidMarkSystem();
    this.scene.add(this.skidMarks.mesh);

    this.particles = new ParticlePool();
    this.scene.add(this.particles.mesh);

    this.tireSmoke = new TireSmokePool();
    this.scene.add(this.tireSmoke.mesh);

    // Lightweight 3D Rain Streak Particle Box
    this.initRainSystem();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private initRainSystem(): void {
    this.rainCount = this.isSoftwareGl ? 320 : 850;
    this.rainPositions = new Float32Array(this.rainCount * 6);
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 54;
      this.rainOffsets[i * 3 + 1] = Math.random() * 26;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 54;
    }

    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbdcf0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  private clearRacers(): void {
    for (const r of this.racers) {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
    }
    this.racers = [];
  }

  private spawnRacers(playerPreset: CarPreset, soloPlayer = false): void {
    this.clearRacers();
    this.selectedPreset = playerPreset;

    const rivalConfigs: Array<{ name: string; preset: CarPreset; skill: number; lane: number }> = [
      {
        name: 'K. Vance',
        preset: {
          ...CAR_PRESETS[1],
          id: 'ai-1',
          name: 'Apex Viper',
          primaryColor: 0x0ea5e9,
          accentColor: 0xf8fafc,
          hexPrimary: '#0EA5E9',
          hexAccent: '#F8FAFC',
        },
        skill: 0.94,
        lane: -4.2,
      },
      {
        name: 'M. Sato',
        preset: {
          ...CAR_PRESETS[2],
          id: 'ai-2',
          name: 'Kuro RS',
          primaryColor: 0x10b981,
          accentColor: 0xfef08a,
          hexPrimary: '#10B981',
          hexAccent: '#FEF08A',
        },
        skill: 0.9,
        lane: 4.2,
      },
      {
        name: 'L. Moretti',
        preset: {
          ...CAR_PRESETS[0],
          id: 'ai-3',
          name: 'Monza GT',
          primaryColor: 0xa855f7,
          accentColor: 0xf472b6,
          hexPrimary: '#A855F7',
          hexAccent: '#F472B6',
        },
        skill: 0.86,
        lane: -2.6,
      },
    ];

    // If player picked Cobalt or Solaris, vary rival color so no two cars look identical
    if (playerPreset.id === 'cobalt') {
      rivalConfigs[0].preset.primaryColor = 0xd92626;
      rivalConfigs[0].preset.hexPrimary = '#D92626';
    }

    const createAgent = (
      id: string,
      name: string,
      preset: CarPreset,
      isPlayer: boolean,
      skill: number,
      lane: number,
    ): RacerAgent => {
      const rig = buildCarModel({
        carId: preset.id,
        primaryColor: preset.primaryColor,
        accentColor: preset.accentColor,
        contactShadowMap: this.textures.contactShadowMap,
        carbonWeaveMap: this.textures.carbonWeaveMap,
        tireTreadMap: this.textures.tireTreadMap,
        brakeRotorMap: this.textures.brakeRotorMap,
        grilleMeshMap: this.textures.grilleMeshMap,
        castShadow: !this.isSoftwareGl,
      });
      this.scene.add(rig.root);

      return {
        id,
        name,
        carName: preset.name,
        isPlayer,
        preset,
        rig,
        pos: new THREE.Vector3(),
        velX: 0,
        velZ: 0,
        heading: 0,
        steerAngle: 0,
        wheelSpin: 0,
        sampleIndex: 0,
        trackDistance: 0,
        lateralOffset: lane,
        hasCrossedStart: false,
        lap: 1,
        sectorsMask: 0,
        lapStartMs: 0,
        bestLapMs: null,
        totalTimeMs: null,
        finished: false,
        totalProgress: 0,
        isDrifting: false,
        driftDir: 0,
        driftCharge: 0,
        driftDuration: 0,
        hardBrakeTimer: 0,
        smokeCooldown: 0,
        nitro: 100,
        boostTimer: 0,
        boostPadCooldown: 0,
        suspHeave: 0,
        suspHeaveVel: 0,
        prevTrackY: 0,
        prevTrackSlope: 0,
        prevForwardSpeed: 0,
        bumpPhase: 0,
        aiLaneTarget: lane,
        aiSkill: skill,
        aiLaneTimer: 1.5,
      };
    };

    const player = createAgent('player', 'You', playerPreset, true, 1.0, soloPlayer ? 0 : 3.8);
    this.racers.push(player);

    if (!soloPlayer) {
      rivalConfigs.forEach((rc, idx) => {
        this.racers.push(createAgent(`ai-${idx + 1}`, rc.name, rc.preset, false, rc.skill, rc.lane));
      });
    }
  }

  private resetGridPositions(isTitleAttract: boolean): void {
    const gridSpecs = [
      { distOffset: -26, lat: 4.0 }, // P4 (Player starts 4th on grid for exciting overtakes!)
      { distOffset: -19, lat: -4.0 }, // P3
      { distOffset: -12, lat: 4.0 }, // P2
      { distOffset: -6, lat: -4.0 }, // P1
    ];

    const pt = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();

    this.racers.forEach((r, idx) => {
      const spec = gridSpecs[idx % gridSpecs.length];
      const startDist = isTitleAttract
        ? (idx * 16 + 40) % this.track.totalLength
        : ((this.track.totalLength + spec.distOffset) % this.track.totalLength);

      this.track.sampleAtDistance(startDist, pt, tan, right);
      r.pos.copy(pt).addScaledVector(right, spec.lat);
      r.heading = Math.atan2(tan.x, tan.z);

      if (isTitleAttract) {
        const cruiseSpeed = 48;
        r.velX = Math.sin(r.heading) * cruiseSpeed;
        r.velZ = Math.cos(r.heading) * cruiseSpeed;
      } else {
        r.velX = 0;
        r.velZ = 0;
      }

      r.steerAngle = 0;
      r.lateralOffset = spec.lat;
      r.trackDistance = startDist;
      r.sampleIndex = Math.floor((startDist / this.track.totalLength) * this.track.samples.length);
      r.hasCrossedStart = isTitleAttract;
      r.lap = 1;
      r.sectorsMask = 0;
      r.lapStartMs = 0;
      r.bestLapMs = null;
      r.totalTimeMs = null;
      r.finished = false;
      r.totalProgress = isTitleAttract ? startDist : spec.distOffset;
      r.isDrifting = false;
      r.driftCharge = 0;
      r.driftDuration = 0;
      r.hardBrakeTimer = 0;
      r.smokeCooldown = 0;
      r.nitro = 100;
      r.boostTimer = 0;
      r.boostPadCooldown = 0;
      r.suspHeave = 0;
      r.suspHeaveVel = 0;
      r.prevTrackY = r.pos.y;
      r.prevTrackSlope = 0;
      r.prevForwardSpeed = isTitleAttract ? 48 : 0;
      r.bumpPhase = idx * 1.7;
      r.aiLaneTarget = spec.lat;

      r.rig.bodyGroup.position.y = 0;
      r.rig.bodyGroup.rotation.set(0, 0, 0);
      this.syncCarTransform(r, 0, 0, 0, 1);
    });

    // Clear old skid marks & smoke whenever racers reset to grid/title
    this.skidMarks?.clear();
    this.tireSmoke?.clear();

    // Snap camera immediately behind player so there's zero initial fly-in
    const player = this.racers[0];
    if (player && !isTitleAttract) {
      const fx = Math.sin(player.heading);
      const fz = Math.cos(player.heading);
      this.camera.position.set(player.pos.x - fx * 10.5, player.pos.y + 4.4, player.pos.z - fz * 10.5);
      this.camera.lookAt(player.pos.x + fx * 12, player.pos.y + 1.2, player.pos.z + fz * 12);
    }
  }

  // Public API for React UI
  public selectCarPreset(preset: CarPreset): void {
    if (this.selectedPreset.id === preset.id) return;
    this.spawnRacers(preset);
    this.resetGridPositions(this.phase === 'title');
    this.emitHud();
  }

  public selectMap(mapId: MapId): void {
    if (this.currentMapId === mapId) return;
    this.currentMapId = mapId;
    this.orbit360Enabled = false;
    this.orbitYawTarget = 0;
    this.orbitYawCurrent = 0;
    this.orbitBlend = 0;

    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = buildRaceTrack(this.textures, !this.isSoftwareGl, mapId);
    this.scene.add(this.track.group);

    this.spawnRacers(this.selectedPreset, this.mode === 'freedrive');
    this.resetGridPositions(this.phase === 'title');
    this.updateAtmosphere(0, true);

    const player = this.racers[0];
    if (player && this.phase === 'title') {
      const ox = Math.cos(this.titleCamAngle) * 8.6;
      const oz = Math.sin(this.titleCamAngle) * 8.6;
      this.camera.position.set(player.pos.x + ox, player.pos.y + 2.65, player.pos.z + oz);
      this.camera.lookAt(player.pos.x, player.pos.y + 0.72, player.pos.z);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.emitHud();
  }

  public getMapId(): MapId {
    return this.currentMapId;
  }

  public startRace(): void {
    this.audio.unlock();
    this.mode = 'race';
    this.orbit360Enabled = false;
    this.orbitYawTarget = 0;
    this.orbitYawCurrent = 0;
    this.orbitBlend = 0;
    this.spawnRacers(this.selectedPreset, false);
    this.resetGridPositions(false);
    this.phase = 'countdown';
    this.countdownTimer = 3.2;
    this.lastCountdownInt = 4;
    this.raceElapsedMs = 0;
    this.freeDriveDistanceMeters = 0;
    this.lapBanner = null;
    this.lapBannerTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.emitHud();
  }

  public startFreeDrive(): void {
    this.audio.unlock();
    this.mode = 'freedrive';
    this.orbit360Enabled = false;
    this.orbitYawTarget = 0;
    this.orbitYawCurrent = 0;
    this.orbitBlend = 0;
    this.spawnRacers(this.selectedPreset, true);
    this.resetGridPositions(false);
    this.phase = 'racing';
    this.countdownTimer = 0;
    this.raceElapsedMs = 0;
    this.freeDriveDistanceMeters = 0;
    this.lapBanner = 'FREE DRIVE';
    this.lapBannerTimer = 1.6;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.emitHud();
  }

  public returnToTitle(): void {
    this.mode = 'race';
    this.phase = 'title';
    this.orbit360Enabled = false;
    this.orbitYawTarget = 0;
    this.orbitYawCurrent = 0;
    this.orbitBlend = 0;
    this.lapBanner = null;
    this.audio.updateContinuous(false, 0, 0, 0, false);
    this.spawnRacers(this.selectedPreset, false);
    this.resetGridPositions(true);
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'racing') {
      this.phase = 'paused';
      this.audio.updateContinuous(false, 0, 0, 0, false);
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'racing';
      this.lastFrameTime = performance.now();
      this.emitHud();
    }
  }

  public cycleCamera(): void {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.orbit360Enabled = false;
    this.orbitYawCurrent = normalizeAngle(this.orbitYawCurrent);
    this.orbitYawTarget = 0;
    this.emitHud();
  }

  public toggleOrbit360(): void {
    if (this.phase !== 'racing' && this.phase !== 'countdown') return;
    if (this.orbit360Enabled || Math.abs(this.orbitYawTarget) > 0.02) {
      this.resetCameraOrbit();
    } else {
      this.orbit360Enabled = true;
      this.emitHud();
    }
  }

  public rotateCameraOrbit(deltaRadians: number): void {
    if (this.phase !== 'racing' && this.phase !== 'countdown') return;
    const wasEnabled = this.orbit360Enabled;
    if (!this.orbit360Enabled) {
      this.orbit360Enabled = true;
    }
    this.orbitYawTarget += deltaRadians;
    if (this.orbitYawTarget > Math.PI * 4) {
      this.orbitYawTarget -= Math.PI * 2;
      this.orbitYawCurrent -= Math.PI * 2;
    } else if (this.orbitYawTarget < -Math.PI * 4) {
      this.orbitYawTarget += Math.PI * 2;
      this.orbitYawCurrent += Math.PI * 2;
    }
    if (!wasEnabled) {
      this.emitHud();
    }
  }

  public resetCameraOrbit(): void {
    const wasActive =
      this.orbit360Enabled ||
      Math.abs(this.orbitYawTarget) > 0.015 ||
      Math.abs(this.orbitYawCurrent) > 0.015;
    this.orbit360Enabled = false;
    this.orbitYawCurrent = normalizeAngle(this.orbitYawCurrent);
    this.orbitYawTarget = 0;
    if (wasActive) {
      this.emitHud();
    }
  }

  public setTouchInput(partial: Partial<TouchInputState>): void {
    this.audio.unlock();
    Object.assign(this.touchInput, partial);
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public setAtmosphere(partial: Partial<AtmosphereConfig>): void {
    this.atmosphere = { ...this.atmosphere, ...partial };
    this.emitHud();
  }

  // Input Handlers
  private onKeyDown(e: KeyboardEvent): void {
    this.audio.unlock();

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'racing' || this.phase === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (e.code === 'KeyC' && !e.repeat) {
      this.cycleCamera();
      return;
    }

    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.startRace();
      return;
    }

    if (this.phase === 'finished' && e.code === 'Enter') {
      e.preventDefault();
      this.startRace();
      return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keysHeld.add(e.code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysHeld.delete(e.code);
  }

  private onWindowBlur(): void {
    this.keysHeld.clear();
    this.touchInput.left = false;
    this.touchInput.right = false;
    this.touchInput.throttle = false;
    this.touchInput.brake = false;
    this.touchInput.drift = false;
    this.touchInput.nitro = false;
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  // Software-WebGL-safe loop scheduler
  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) * 0.001;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private stepSimulation(dt: number): void {
    if (this.phase === 'paused') {
      this.updateAtmosphere(dt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.5);
      return;
    }

    if (this.lapBannerTimer > 0) {
      this.lapBannerTimer -= dt;
      if (this.lapBannerTimer <= 0) {
        this.lapBanner = null;
      }
    }

    // Countdown sequence
    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const ceilVal = Math.max(0, Math.ceil(this.countdownTimer));
      if (ceilVal < this.lastCountdownInt && ceilVal >= 0) {
        this.lastCountdownInt = ceilVal;
        if (ceilVal > 0) {
          this.audio.playCountdownBeep(false);
        } else {
          this.audio.playCountdownBeep(true);
          this.phase = 'racing';
          this.lapBanner = 'GO!';
          this.lapBannerTimer = 1.1;
        }
        this.emitHud();
      }
      this.updateCamera(dt);
      this.updateAtmosphere(dt);
      return;
    }

    this.simTimeSec += dt;
    if (this.phase === 'racing') {
      this.raceElapsedMs += dt * 1000;
    }

    // Step each racer
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const useAutopilot = !r.isPlayer || this.phase === 'title' || this.phase === 'finished';
      if (useAutopilot) {
        this.stepAiRacer(r, i, dt);
      } else {
        this.stepPlayerRacer(r, i, dt);
      }
    }

    // Car-to-car collision separation & impulse
    this.resolveCarCollisions();

    // Update standings order
    this.updateStandings();

    // Update particles, tire smoke, skid marks, camera & atmosphere
    this.particles.update(dt);
    this.tireSmoke.setFog(this.fogExp2.color, this.fogExp2.density);
    this.tireSmoke.update(dt);
    this.skidMarks.update(this.simTimeSec, this.rainFactor, this.fogExp2.color, this.fogExp2.density);
    this.updateCamera(dt);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.2);
    this.updateAtmosphere(dt);

    const leadCar = this.racers[0];

    // Audio synthesis
    if (this.phase === 'racing' && leadCar) {
      const speed = Math.hypot(leadCar.velX, leadCar.velZ);
      const speedNorm = THREE.MathUtils.clamp(speed / leadCar.preset.topSpeed, 0, 1.2);
      const rpm = this.computeRpm(speed, leadCar.preset.topSpeed).rpm;
      const driftSound = leadCar.isDrifting ? THREE.MathUtils.clamp((speed - 18) / 45, 0.2, 1) : 0;
      this.audio.updateContinuous(true, rpm, speedNorm, driftSound, leadCar.boostTimer > 0);
    } else {
      this.audio.updateContinuous(false, 0, 0, 0, false);
    }

    // Throttled HUD updates (~20Hz) so React doesn't churn on every frame
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.048) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateAtmosphere(dt: number, instant = false): void {
    this.atmoTimeSec += dt;

    const targetDay = this.atmosphere.timeOfDay === 'daylight' ? 1 : 0;
    const targetSunset = this.atmosphere.timeOfDay === 'sunset' ? 1 : 0;
    const targetNight = this.atmosphere.timeOfDay === 'night' ? 1 : 0;
    const targetRain = this.atmosphere.rain ? 1 : 0;

    if (instant) {
      this.dayWeight = targetDay;
      this.sunsetWeight = targetSunset;
      this.nightWeight = targetNight;
      this.rainFactor = targetRain;
    } else {
      this.dayWeight = THREE.MathUtils.damp(this.dayWeight, targetDay, 3.2, dt);
      this.sunsetWeight = THREE.MathUtils.damp(this.sunsetWeight, targetSunset, 3.2, dt);
      this.nightWeight = THREE.MathUtils.damp(this.nightWeight, targetNight, 3.2, dt);
      this.rainFactor = THREE.MathUtils.damp(this.rainFactor, targetRain, 2.4, dt);
    }

    const wSum = Math.max(0.001, this.dayWeight + this.sunsetWeight + this.nightWeight);
    const dw = this.dayWeight / wSum;
    const sw = this.sunsetWeight / wSum;
    const nw = this.nightWeight / wSum;
    const rf = this.rainFactor;

    // Interpolate sun/moon direction vector
    _sunDirVec
      .set(0, 0, 0)
      .addScaledVector(_daySunDir, dw)
      .addScaledVector(_sunsetSunDir, sw)
      .addScaledVector(_nightMoonDir, nw)
      .normalize();
    this.skyUniforms.uSunDir.value.copy(_sunDirVec);

    // Helper blend stored in pre-allocated colors (zero allocations)
    const blendTriColor = (out: THREE.Color, cDay: THREE.Color, cSun: THREE.Color, cNight: THREE.Color) => {
      out.setRGB(
        cDay.r * dw + cSun.r * sw + cNight.r * nw,
        cDay.g * dw + cSun.g * sw + cNight.g * nw,
        cDay.b * dw + cSun.b * sw + cNight.b * nw,
      );
    };

    // Sun / Moon Light color & intensity
    blendTriColor(_colA, _daySunCol, _sunsetSunCol, _nightMoonCol);
    _colA.lerp(_rainSunTint, rf * 0.45);
    this.sunLight.color.copy(_colA);
    const baseSunInt = dw * 2.85 + sw * 2.45 + nw * 0.62;
    this.sunLight.intensity = baseSunInt * THREE.MathUtils.lerp(1.0, 0.36, rf);

    // Move shadow-casting directional light with lead car along sun direction
    const leadCar = this.racers[0];
    if (leadCar) {
      this.sunLight.position.copy(leadCar.pos).addScaledVector(_sunDirVec, 155);
      this.sunLight.target.position.copy(leadCar.pos);
    }

    // Hemisphere Sky & Ground fill light
    blendTriColor(_colA, _dayHemiSky, _sunsetHemiSky, _nightHemiSky);
    _colA.lerp(_rainSkyHorizon, rf * 0.48 * (1 - nw * 0.6));
    this.hemiLight.color.copy(_colA);

    blendTriColor(_colB, _dayHemiGround, _sunsetHemiGround, _nightHemiGround);
    this.hemiLight.groundColor.copy(_colB);
    this.hemiLight.intensity = (dw * 1.05 + sw * 0.95 + nw * 0.48) * THREE.MathUtils.lerp(1.0, 0.85, rf);

    // Rim backlight
    blendTriColor(_colC, _dayRimCol, _sunsetRimCol, _nightRimCol);
    this.rimLight.color.copy(_colC);
    this.rimLight.intensity = (dw * 0.55 + sw * 0.52 + nw * 0.36) * THREE.MathUtils.lerp(1.0, 0.65, rf);
    this.rimLight.position.set(-_sunDirVec.x * 140, 75, -_sunDirVec.z * 140);

    // Sky Dome shader colors
    blendTriColor(this.skyUniforms.uZenithColor.value, _dayZenith, _sunsetZenith, _nightZenith);
    blendTriColor(this.skyUniforms.uMidColor.value, _dayMidSky, _sunsetMidSky, _nightMidSky);
    blendTriColor(this.skyUniforms.uHorizonColor.value, _dayHorizon, _sunsetHorizon, _nightHorizon);
    blendTriColor(this.skyUniforms.uSunColor.value, _daySunCol, _sunsetSunCol, _nightMoonCol);
    blendTriColor(this.skyUniforms.uCloudLitColor.value, _dayCloudLit, _sunsetCloudLit, _nightCloudLit);
    blendTriColor(this.skyUniforms.uCloudShadeColor.value, _dayCloudShade, _sunsetCloudShade, _nightCloudShade);

    // Storm cloud overcast tint
    blendTriColor(_colA, _rainSkyHorizon, _rainSunsetHorizon, _rainNightHorizon);
    this.skyUniforms.uHorizonColor.value.lerp(_colA, rf * 0.82);
    this.skyUniforms.uMidColor.value.lerp(_colA, rf * 0.65);
    this.skyUniforms.uZenithColor.value.lerp(_colA, rf * 0.5);
    this.skyUniforms.uCloudLitColor.value.lerp(_rainCloudLit, rf * 0.72 * (1 - nw * 0.7));
    this.skyUniforms.uCloudShadeColor.value.lerp(_rainCloudShade, rf * 0.75 * (1 - nw * 0.65));

    this.skyUniforms.uStarIntensity.value = Math.max(0, nw * 1.15 - sw * 0.2);
    this.skyUniforms.uMoonIntensity.value = nw;
    this.skyUniforms.uOvercast.value = rf;
    this.skyUniforms.uTime.value = this.atmoTimeSec;

    // Keep sky dome centered on camera XZ
    this.skyDome.position.set(this.camera.position.x, 0, this.camera.position.z);

    // Fog & Scene Background & Exposure & Environment Reflection Intensity
    this.fogExp2.color.copy(this.skyUniforms.uHorizonColor.value);
    this.fogExp2.density = dw * 0.00112 + sw * 0.00155 + nw * 0.00185 + rf * 0.00125;
    (this.scene.background as THREE.Color).copy(this.fogExp2.color);
    this.renderer.toneMappingExposure = dw * 1.08 + sw * 1.12 + nw * 1.16 - rf * 0.06;
    this.scene.environmentIntensity = (dw * 1.04 + sw * 0.88 + nw * 0.44) * THREE.MathUtils.lerp(1.0, 0.78, rf);

    // Track road wetness, puddles, streetlight pools & reflector glow
    this.track.setAtmosphereState(rf, nw, sw, this.atmoTimeSec);

    // Pooled 5-Light Streetlight Illumination nearest to lead car
    const streetPower = sw * 7.5 + nw * 22.0 + rf * (sw * 2.5 + nw * 4.5);
    const lights = this.track.streetLightPositions;
    if (streetPower > 0.3 && leadCar && lights.length > 0) {
      for (let k = 0; k < 5; k++) {
        this.nearestStreetIndices[k] = -1;
        this.nearestStreetDistSq[k] = Infinity;
      }
      const cx = leadCar.pos.x;
      const cz = leadCar.pos.z;
      for (let i = 0; i < lights.length; i++) {
        const lp = lights[i];
        const dSq = (lp.x - cx) * (lp.x - cx) + (lp.z - cz) * (lp.z - cz);
        // Insertion into top-5 nearest
        if (dSq < this.nearestStreetDistSq[4]) {
          let slot = 4;
          while (slot > 0 && dSq < this.nearestStreetDistSq[slot - 1]) {
            this.nearestStreetDistSq[slot] = this.nearestStreetDistSq[slot - 1];
            this.nearestStreetIndices[slot] = this.nearestStreetIndices[slot - 1];
            slot--;
          }
          this.nearestStreetDistSq[slot] = dSq;
          this.nearestStreetIndices[slot] = i;
        }
      }
      for (let k = 0; k < 5; k++) {
        const pl = this.streetPointLights[k];
        const idx = this.nearestStreetIndices[k];
        if (idx >= 0) {
          pl.position.copy(lights[idx]);
          pl.intensity = streetPower;
        } else {
          pl.intensity = 0;
        }
      }
    } else {
      for (let k = 0; k < 5; k++) {
        this.streetPointLights[k].intensity = 0;
      }
    }

    // Car Headlights (SpotLight on player nose + volumetric beam cones + DRL/running lights on all cars)
    const headlightFactor = THREE.MathUtils.clamp(nw + sw * 0.65 + rf * 0.45, 0, 1);
    this.headlightFactor = headlightFactor;
    if (leadCar && headlightFactor > 0.04) {
      const fx = Math.sin(leadCar.heading);
      const fz = Math.cos(leadCar.heading);
      this.playerHeadlight.position.set(leadCar.pos.x + fx * 2.15, leadCar.pos.y + 0.72, leadCar.pos.z + fz * 2.15);
      this.playerHeadlight.target.position.set(leadCar.pos.x + fx * 28, leadCar.pos.y + 0.1, leadCar.pos.z + fz * 28);
      this.playerHeadlight.intensity = headlightFactor * (nw * 46 + sw * 22 + rf * 14);
    } else {
      this.playerHeadlight.intensity = 0;
    }

    const showBeams = headlightFactor > 0.06;
    const beamOpacity = headlightFactor * (0.14 + rf * 0.06);
    const bulbEmissive = 1.25 + headlightFactor * 3.35;
    const tailRunningEmissive = 0.25 + headlightFactor * 1.35;
    for (const r of this.racers) {
      r.rig.headlightMat.emissiveIntensity = bulbEmissive;
      r.rig.runningLightMat.emissiveIntensity = tailRunningEmissive;
      r.rig.headlightBeamMat.opacity = beamOpacity;
      for (const cone of r.rig.headlightBeams) {
        cone.visible = showBeams;
      }
    }

    // 3D Rain Streak Particles wrapped cleanly around active camera view
    if (rf > 0.015) {
      this.rainLines.visible = true;
      this.rainMat.opacity = rf * (0.34 - nw * 0.06);
      const centerX = leadCar ? leadCar.pos.x : this.camera.position.x;
      const centerY = leadCar ? leadCar.pos.y : this.camera.position.y;
      const centerZ = leadCar ? leadCar.pos.z : this.camera.position.z;

      const boxW = 54;
      const boxH = 26;
      const fallSpeed = 34;
      const windX = 2.6;
      const streakLen = 1.05;

      for (let i = 0; i < this.rainCount; i++) {
        const oi = i * 3;
        this.rainOffsets[oi] -= windX * dt;
        this.rainOffsets[oi + 1] -= fallSpeed * dt;

        if (this.rainOffsets[oi + 1] < -2) {
          this.rainOffsets[oi + 1] += boxH;
        }
        if (this.rainOffsets[oi] < -boxW * 0.5) this.rainOffsets[oi] += boxW;
        if (this.rainOffsets[oi] > boxW * 0.5) this.rainOffsets[oi] -= boxW;

        const wx = centerX + this.rainOffsets[oi];
        const wy = centerY + this.rainOffsets[oi + 1];
        const wz = centerZ + this.rainOffsets[oi + 2];

        const pi = i * 6;
        this.rainPositions[pi] = wx;
        this.rainPositions[pi + 1] = wy;
        this.rainPositions[pi + 2] = wz;
        this.rainPositions[pi + 3] = wx - windX * 0.032;
        this.rainPositions[pi + 4] = wy - streakLen;
        this.rainPositions[pi + 5] = wz;
      }
      (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }
  }

  private stepPlayerRacer(r: RacerAgent, racerIdx: number, dt: number): void {
    const throttleIn =
      this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') || this.touchInput.throttle ? 1 : 0;
    const brakeIn =
      this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') || this.touchInput.brake ? 1 : 0;
    const steerLeft =
      this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') || this.touchInput.left ? 1 : 0;
    const steerRight =
      this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') || this.touchInput.right ? 1 : 0;
    const steerInput = steerLeft - steerRight; // +1 = turn left (heading increases), -1 = turn right
    const driftHeld = this.keysHeld.has('Space') || this.touchInput.drift;
    const nitroHeld =
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.keysHeld.has('KeyN') ||
      this.touchInput.nitro;

    this.applyCarPhysics(r, racerIdx, dt, throttleIn, brakeIn, steerInput, driftHeld, nitroHeld);
  }

  private stepAiRacer(r: RacerAgent, racerIdx: number, dt: number): void {
    const player = this.racers[0];
    // Look ahead along track
    const speed = Math.hypot(r.velX, r.velZ);
    const lookAheadDist = THREE.MathUtils.clamp(18 + speed * 0.48, 18, 48);
    const targetDist = (r.trackDistance + lookAheadDist) % this.track.totalLength;

    r.aiLaneTimer -= dt;
    if (r.aiLaneTimer <= 0) {
      r.aiLaneTimer = 1.6 + Math.random() * 2.0;
      r.aiLaneTarget = (Math.random() - 0.5) * (this.track.roadWidth - 6.2);
    }

    // Basic collision avoidance with cars right ahead
    for (const other of this.racers) {
      if (other === r) continue;
      const dSq = r.pos.distanceToSquared(other.pos);
      if (dSq < 14 * 14) {
        r.aiLaneTarget = other.lateralOffset > 0 ? -4.5 : 4.5;
      }
    }

    this.track.sampleAtDistance(targetDist, _vecA, _vecB, _vecC);
    _vecA.addScaledVector(_vecC, r.aiLaneTarget);

    const dx = _vecA.x - r.pos.x;
    const dz = _vecA.z - r.pos.z;
    const targetHeading = Math.atan2(dx, dz);
    const headingErr = normalizeAngle(targetHeading - r.heading);
    const steerInput = THREE.MathUtils.clamp(headingErr * 2.1, -1, 1);

    // Corner speed management + subtle rubber-banding in active races
    const proj = this.track.projectOntoTrack(r.pos, r.sampleIndex);
    const absCurv = Math.abs(proj.curvature);
    let paceMult = r.aiSkill;
    if (this.phase === 'racing' && player && !player.finished) {
      const gap = player.totalProgress - r.totalProgress;
      if (gap > 35) paceMult = Math.min(1.04, r.aiSkill + 0.08);
      else if (gap < -45) paceMult = Math.max(0.78, r.aiSkill - 0.08);
    } else if (this.phase === 'title') {
      paceMult = 0.72;
    }

    const cornerMaxSpeed = absCurv > 0.01 ? 42 : absCurv > 0.006 ? 56 : r.preset.topSpeed;
    const desiredSpeed = cornerMaxSpeed * paceMult;

    const throttle = speed < desiredSpeed ? 1 : 0.15;
    const brake = speed > desiredSpeed + 8 ? 0.65 : 0;
    const useNitro = this.phase === 'racing' && absCurv < 0.004 && r.nitro > 45 && Math.random() < 0.015;

    this.applyCarPhysics(r, racerIdx, dt, throttle, brake, steerInput, false, useNitro);
  }

  private applyCarPhysics(
    r: RacerAgent,
    racerIdx: number,
    dt: number,
    throttle: number,
    brake: number,
    steerInput: number,
    driftHeld: boolean,
    nitroHeld: boolean,
  ): void {
    const fx = Math.sin(r.heading);
    const fz = Math.cos(r.heading);
    const rx = Math.cos(r.heading);
    const rz = -Math.sin(r.heading);

    let forwardSpeed = r.velX * fx + r.velZ * fz;
    let lateralSpeed = r.velX * rx + r.velZ * rz;

    // Nitro / Boost management
    if (r.boostPadCooldown > 0) r.boostPadCooldown -= dt;
    if (r.boostTimer > 0) r.boostTimer -= dt;

    let nitroBurning = false;
    if (nitroHeld && r.nitro > 1 && throttle > 0.1) {
      nitroBurning = true;
      r.nitro = Math.max(0, r.nitro - dt * 28);
      r.boostTimer = Math.max(r.boostTimer, 0.08);
    } else {
      // Passive subtle nitro regen
      r.nitro = Math.min(100, r.nitro + dt * 3.2);
    }

    const boostActive = r.boostTimer > 0 || nitroBurning;
    const topSpeed = r.preset.topSpeed * (boostActive ? 1.22 : 1.0);
    const accel = r.preset.accel * (boostActive ? 1.45 : 1.0);

    // Drift state transitions
    const canDrift = Math.abs(forwardSpeed) > 24 && (Math.abs(steerInput) > 0.25 || r.isDrifting);
    if (driftHeld && canDrift) {
      if (!r.isDrifting) {
        r.isDrifting = true;
        r.driftDir = steerInput !== 0 ? Math.sign(steerInput) : 1;
      }
      r.driftCharge = Math.min(100, r.driftCharge + dt * 44);
      r.nitro = Math.min(100, r.nitro + dt * 11);
    } else {
      if (r.isDrifting) {
        // Mini-turbo burst on releasing a charged drift!
        if (r.driftCharge >= 35) {
          r.boostTimer = Math.max(r.boostTimer, 0.75 + (r.driftCharge / 100) * 0.65);
          if (r.isPlayer) this.audio.playBoostPad();
        }
        r.isDrifting = false;
        r.driftCharge = 0;
      }
    }

    // Longitudinal acceleration & braking
    if (throttle > 0) {
      if (forwardSpeed < topSpeed) {
        const speedRatio = Math.max(0, forwardSpeed / topSpeed);
        const torqueCurve = 1.15 - 0.55 * speedRatio;
        forwardSpeed += accel * throttle * torqueCurve * dt;
      } else {
        forwardSpeed = THREE.MathUtils.lerp(forwardSpeed, topSpeed, dt * 2.4);
      }
    }

    if (brake > 0) {
      if (forwardSpeed > 2) {
        forwardSpeed -= 52 * brake * dt;
      } else {
        forwardSpeed = Math.max(-22, forwardSpeed - 20 * brake * dt);
      }
    }

    // Aerodynamic drag & rolling resistance
    if (throttle === 0 && brake === 0) {
      forwardSpeed *= Math.exp(-1.15 * dt);
    } else {
      forwardSpeed *= Math.exp(-0.18 * dt);
    }

    // Steering & Yaw rate
    const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 14, 0, 1);
    const highSpeedDamp = 1 - THREE.MathUtils.clamp((Math.abs(forwardSpeed) - 32) / 95, 0, 0.35);
    const steerDirectionSign = forwardSpeed >= -0.5 ? 1 : -1;
    const baseTurnRate = 2.05 * r.preset.handling * highSpeedDamp;
    const driftTurnBonus = r.isDrifting ? 1.28 : 1.0;

    const targetYawRate = steerInput * baseTurnRate * driftTurnBonus * speedFactor * steerDirectionSign;
    r.heading = normalizeAngle(r.heading + targetYawRate * dt);
    r.steerAngle = THREE.MathUtils.damp(r.steerAngle, steerInput * 0.42, 12, dt);

    // Recompute basis after yaw update
    const nfx = Math.sin(r.heading);
    const nfz = Math.cos(r.heading);
    const nrx = Math.cos(r.heading);
    const nrz = -Math.sin(r.heading);

    // Lateral tire grip (tight normally, loose slide when drifting)
    const gripDecay = r.isDrifting ? 3.2 : 10.5;
    if (r.isDrifting) {
      lateralSpeed += -steerInput * 10.5 * dt;
    }
    lateralSpeed *= Math.exp(-gripDecay * dt);

    r.velX = nfx * forwardSpeed + nrx * lateralSpeed;
    r.velZ = nfz * forwardSpeed + nrz * lateralSpeed;

    // Integrate horizontal position
    r.pos.x += r.velX * dt;
    r.pos.z += r.velZ * dt;

    // Project onto track for height, barriers, boost pads, and lap progress
    const prevDist = r.trackDistance;
    const proj = this.track.projectOntoTrack(r.pos, r.sampleIndex);
    r.sampleIndex = proj.sampleIndex;
    r.trackDistance = proj.distance;
    r.lateralOffset = proj.lateralOffset;
    r.pos.y = proj.trackY;

    // Barrier containment (soft bounce off track guardrails)
    const maxLat = this.track.halfWidth + 0.6;
    if (Math.abs(proj.lateralOffset) > maxLat) {
      const sign = Math.sign(proj.lateralOffset);
      const excess = Math.abs(proj.lateralOffset) - maxLat;
      r.pos.addScaledVector(proj.right, -sign * excess);
      r.lateralOffset = sign * maxLat;

      // Reflect outward velocity component gently
      const vDotRight = r.velX * proj.right.x + r.velZ * proj.right.z;
      if (vDotRight * sign > 0) {
        r.velX -= proj.right.x * vDotRight * 1.32;
        r.velZ -= proj.right.z * vDotRight * 1.32;
        r.velX *= 0.84;
        r.velZ *= 0.84;

        if (r.isPlayer && Math.abs(vDotRight) > 7) {
          this.audio.playCollision(Math.min(1, Math.abs(vDotRight) / 22));
          this.shakeIntensity = Math.min(0.65, this.shakeIntensity + 0.35);
          this.hitstopTimer = 0.032;
          this.spawnSparks(r.pos.x, r.pos.y + 0.5, r.pos.z, 6);
        }
      }
    }

    // Check Boost Pads
    if (r.boostPadCooldown <= 0) {
      for (const pad of this.track.boostPads) {
        let dDelta = Math.abs(r.trackDistance - pad.distance);
        if (dDelta > this.track.totalLength * 0.5) {
          dDelta = this.track.totalLength - dDelta;
        }
        if (dDelta < pad.length * 0.55 && Math.abs(r.lateralOffset - pad.lateralOffset) < pad.width * 0.65) {
          r.boostTimer = 1.25;
          r.boostPadCooldown = 1.4;
          r.nitro = Math.min(100, r.nitro + 22);
          if (r.isPlayer) this.audio.playBoostPad();
          break;
        }
      }
    }

    // Free Drive odometer accumulation (unlimited continuous cruising, no laps/finish)
    if (this.mode === 'freedrive' && this.phase === 'racing' && r.isPlayer) {
      this.freeDriveDistanceMeters += Math.abs(forwardSpeed) * dt;
    }

    // Sector & Lap Progression (Race Mode only)
    if (this.mode === 'race' && this.phase === 'racing' && !r.finished) {
      const frac = r.trackDistance / this.track.totalLength;
      if (!r.hasCrossedStart) {
        if (prevDist > this.track.totalLength * 0.75 && r.trackDistance < this.track.totalLength * 0.25) {
          r.hasCrossedStart = true;
          r.lap = 1;
          r.lapStartMs = this.raceElapsedMs;
          r.sectorsMask = 0;
        }
      } else {
        if (frac > 0.2 && frac < 0.42) r.sectorsMask |= 1;
        if (frac > 0.45 && frac < 0.68) r.sectorsMask |= 2;
        if (frac > 0.7 && frac < 0.92) r.sectorsMask |= 4;

        // Crossed start/finish line forward after visiting all 3 sectors
        if (
          r.sectorsMask === 7 &&
          prevDist > this.track.totalLength * 0.78 &&
          r.trackDistance < this.track.totalLength * 0.22
        ) {
          const lapDuration = this.raceElapsedMs - r.lapStartMs;
          if (r.bestLapMs === null || lapDuration < r.bestLapMs) {
            r.bestLapMs = lapDuration;
          }
          r.lapStartMs = this.raceElapsedMs;
          r.sectorsMask = 0;

          if (r.lap >= TOTAL_LAPS) {
            r.finished = true;
            r.totalTimeMs = this.raceElapsedMs;
            if (r.isPlayer) {
              this.audio.playLapComplete(true);
              this.phase = 'finished';
              this.lapBanner = 'FINISH!';
              this.lapBannerTimer = 2.5;
              this.emitHud();
            }
          } else {
            r.lap += 1;
            if (r.isPlayer) {
              this.audio.playLapComplete(false);
              this.lapBanner = r.lap === TOTAL_LAPS ? 'FINAL LAP' : `LAP ${r.lap} / ${TOTAL_LAPS}`;
              this.lapBannerTimer = 2.0;
            }
          }
        }
      }

      // Compute continuous progress score for accurate live leaderboard
      if (!r.hasCrossedStart) {
        r.totalProgress = r.trackDistance > this.track.totalLength * 0.5 ? r.trackDistance - this.track.totalLength : r.trackDistance;
      } else {
        const adjustedDist =
          r.sectorsMask === 0 && r.trackDistance > this.track.totalLength * 0.82
            ? r.trackDistance - this.track.totalLength
            : r.trackDistance;
        r.totalProgress = (r.lap - 1) * this.track.totalLength + adjustedDist;
      }
    } else if (r.finished) {
      r.totalProgress = TOTAL_LAPS * this.track.totalLength + (1000000 - (r.totalTimeMs ?? 999999));
    }

    // Longitudinal acceleration & tire-slip telemetry (used for weight transfer, skid marks & tire smoke)
    const safeDt = Math.max(0.004, dt);
    const absSpeed = Math.abs(forwardSpeed);
    const longAccel = THREE.MathUtils.clamp((forwardSpeed - r.prevForwardSpeed) / safeDt, -55, 55);
    r.prevForwardSpeed = forwardSpeed;

    const visualDriftOffset = r.isDrifting ? steerInput * 0.26 : 0;
    const carYaw = r.heading + visualDriftOffset;
    const carFx = Math.sin(carYaw);
    const carFz = Math.cos(carYaw);
    const carRx = Math.cos(carYaw);
    const carRz = -Math.sin(carYaw);

    // Physics-based tire slip evaluation (independent of raw key presses)
    const totalSpeed = Math.hypot(r.velX, r.velZ);
    if (r.isDrifting && totalSpeed > 15) {
      r.driftDuration += safeDt;
    } else {
      r.driftDuration = 0;
    }

    const visLatVel = r.velX * carRx + r.velZ * carRz;
    const velHeading = totalSpeed > 2 ? Math.atan2(r.velX, r.velZ) : carYaw;
    const slipAngle = totalSpeed > 5 && forwardSpeed > 3 ? Math.abs(normalizeAngle(carYaw - velHeading)) : 0;

    const rearSlideActive =
      (r.isDrifting && totalSpeed > 15) || (Math.abs(visLatVel) > 8.5 && totalSpeed > 22);
    let driftOpacity = 0;
    if (rearSlideActive) {
      const slipStrength = THREE.MathUtils.clamp(
        (Math.abs(visLatVel) - 1.2) / 13.0 + slipAngle * 1.1,
        0.18,
        1.0,
      );
      const sustainFactor = THREE.MathUtils.clamp(
        0.45 + (r.driftCharge / 100) * 0.4 + Math.min(r.driftDuration, 2.5) * 0.08,
        0.35,
        1.0,
      );
      driftOpacity = THREE.MathUtils.clamp(
        0.28 + slipStrength * 0.34 + sustainFactor * 0.3,
        0.32,
        0.9,
      );
    }

    // Hard braking traction loss (gentle braking or brief taps produce zero marks)
    const brakeDecel = forwardSpeed > 4 ? -longAccel : 0;
    if (brake >= 0.5 && brakeDecel >= 22 && forwardSpeed > 12 && !r.isDrifting) {
      r.hardBrakeTimer += safeDt;
    } else {
      r.hardBrakeTimer = Math.max(0, r.hardBrakeTimer - safeDt * 6.0);
    }

    let frontBrakeOpacity = 0;
    let rearBrakeOpacity = 0;
    if (r.hardBrakeTimer > 0.055 && forwardSpeed > 12 && !r.isDrifting) {
      const decelNorm = THREE.MathUtils.clamp((brakeDecel - 20) / 30, 0.1, 1.0);
      const speedNorm = THREE.MathUtils.clamp((forwardSpeed - 10) / 30, 0.25, 1.0);
      const rampNorm = THREE.MathUtils.clamp((r.hardBrakeTimer - 0.055) / 0.16, 0.3, 1.0);
      frontBrakeOpacity = THREE.MathUtils.clamp(
        (0.28 + 0.58 * decelNorm) * speedNorm * rampNorm,
        0,
        0.86,
      );
      rearBrakeOpacity = frontBrakeOpacity * 0.78;
    }

    // Exact 4-wheel contact points matching carModel.ts chassis wheel offsets
    const wheelBase = racerIdx * 4;
    const flX = r.pos.x + carRx * -0.92 + carFx * 1.44;
    const flZ = r.pos.z + carRz * -0.92 + carFz * 1.44;
    const frX = r.pos.x + carRx * 0.92 + carFx * 1.44;
    const frZ = r.pos.z + carRz * 0.92 + carFz * 1.44;
    const rlX = r.pos.x + carRx * -0.945 + carFx * -1.38;
    const rlZ = r.pos.z + carRz * -0.945 + carFz * -1.38;
    const rrX = r.pos.x + carRx * 0.945 + carFx * -1.38;
    const rrZ = r.pos.z + carRz * 0.945 + carFz * -1.38;

    if (frontBrakeOpacity > 0.04 && totalSpeed > 2.5) {
      this.skidMarks.recordWheelContact(
        wheelBase,
        flX,
        flZ,
        r.velX,
        r.velZ,
        0.28,
        frontBrakeOpacity,
        this.track,
        r.sampleIndex,
        this.simTimeSec,
      );
      this.skidMarks.recordWheelContact(
        wheelBase + 1,
        frX,
        frZ,
        r.velX,
        r.velZ,
        0.28,
        frontBrakeOpacity,
        this.track,
        r.sampleIndex,
        this.simTimeSec,
      );
    } else {
      this.skidMarks.endWheel(wheelBase);
      this.skidMarks.endWheel(wheelBase + 1);
    }

    const rearSkidOpacity = Math.max(driftOpacity, rearBrakeOpacity);
    if (rearSkidOpacity > 0.04 && totalSpeed > 2.5) {
      // Include angular tail-swing velocity so rear drift arcs follow actual tire travel paths
      const rlRelX = rlX - r.pos.x;
      const rlRelZ = rlZ - r.pos.z;
      const rrRelX = rrX - r.pos.x;
      const rrRelZ = rrZ - r.pos.z;
      const rearWidth = driftOpacity > 0.1 ? 0.34 : 0.31;

      this.skidMarks.recordWheelContact(
        wheelBase + 2,
        rlX,
        rlZ,
        r.velX + rlRelZ * targetYawRate,
        r.velZ - rlRelX * targetYawRate,
        rearWidth,
        rearSkidOpacity,
        this.track,
        r.sampleIndex,
        this.simTimeSec,
      );
      this.skidMarks.recordWheelContact(
        wheelBase + 3,
        rrX,
        rrZ,
        r.velX + rrRelZ * targetYawRate,
        r.velZ - rrRelX * targetYawRate,
        rearWidth,
        rearSkidOpacity,
        this.track,
        r.sampleIndex,
        this.simTimeSec,
      );
    } else {
      this.skidMarks.endWheel(wheelBase + 2);
      this.skidMarks.endWheel(wheelBase + 3);
    }

    // Realistic tire smoke at active tire contact patches (light -> dense on drift, subtle on hard brake)
    r.smokeCooldown -= safeDt;
    const onPavedTrack = Math.abs(r.lateralOffset) <= this.track.halfWidth + 0.45;
    const wetSmokeAtten = 1 - this.rainFactor * 0.48;
    if (onPavedTrack && r.smokeCooldown <= 0) {
      if (driftOpacity > 0.25 && totalSpeed > 15) {
        const aggressive = THREE.MathUtils.clamp((driftOpacity - 0.38) / 0.5, 0, 1);
        r.smokeCooldown = THREE.MathUtils.lerp(0.036, 0.02, aggressive);

        const baseAlpha = THREE.MathUtils.lerp(0.18, 0.38, aggressive) * wetSmokeAtten;
        const startSize = THREE.MathUtils.lerp(0.36, 0.54, aggressive);
        const endSize = THREE.MathUtils.lerp(1.15, 1.85, aggressive);
        const maxAge = THREE.MathUtils.lerp(0.55, 0.84, aggressive);
        const puffCount = aggressive > 0.55 ? 2 : 1;

        for (let p = 0; p < puffCount; p++) {
          for (const [wx, wz] of [
            [rlX, rlZ],
            [rrX, rrZ],
          ]) {
            this.tireSmoke.spawn(
              wx + (Math.random() - 0.5) * 0.16,
              r.pos.y + 0.14 + Math.random() * 0.06,
              wz + (Math.random() - 0.5) * 0.16,
              r.velX * 0.16 - carFx * 1.8 + (Math.random() - 0.5) * 1.4,
              0.55 + Math.random() * 0.65,
              r.velZ * 0.16 - carFz * 1.8 + (Math.random() - 0.5) * 1.4,
              startSize,
              endSize,
              baseAlpha,
              maxAge,
              0.84 + Math.random() * 0.1,
            );
          }
        }
      } else if (frontBrakeOpacity > 0.35 && forwardSpeed > 18) {
        r.smokeCooldown = 0.048;
        const brakeSmokeAlpha = THREE.MathUtils.clamp(frontBrakeOpacity * 0.24, 0.08, 0.22) * wetSmokeAtten;
        for (const [wx, wz] of [
          [flX, flZ],
          [frX, frZ],
          [rlX, rlZ],
          [rrX, rrZ],
        ]) {
          if (Math.random() > 0.65) continue;
          this.tireSmoke.spawn(
            wx + (Math.random() - 0.5) * 0.12,
            r.pos.y + 0.13,
            wz + (Math.random() - 0.5) * 0.12,
            r.velX * 0.12 + (Math.random() - 0.5) * 0.9,
            0.42 + Math.random() * 0.45,
            r.velZ * 0.12 + (Math.random() - 0.5) * 0.9,
            0.3,
            0.95,
            brakeSmokeAlpha,
            0.45,
            0.88,
          );
        }
      }
    }

    // Rain Tire Spray & Nitro Exhaust Particles
    if (this.rainFactor > 0.22 && Math.abs(forwardSpeed) > 16 && Math.random() < 0.65) {
      for (const side of [-0.92, 0.92]) {
        const wx = r.pos.x - nfx * 1.55 + nrx * side;
        const wz = r.pos.z - nfz * 1.55 + nrz * side;
        this.particles.spawn(
          wx,
          r.pos.y + 0.2,
          wz,
          -nfx * 4.5 + (Math.random() - 0.5) * 1.8,
          1.1 + Math.random() * 1.3,
          -nfz * 4.5 + (Math.random() - 0.5) * 1.8,
          0xc8d8ea,
          0.32,
          1.2,
          0.35,
        );
      }
    }

    if (boostActive && Math.random() < 0.85) {
      const ex = r.pos.x - nfx * 2.5;
      const ez = r.pos.z - nfz * 2.5;
      this.particles.spawn(
        ex + (Math.random() - 0.5) * 0.4,
        r.pos.y + 0.3,
        ez + (Math.random() - 0.5) * 0.4,
        -nfx * 8 + (Math.random() - 0.5) * 2,
        0.5,
        -nfz * 8 + (Math.random() - 0.5) * 2,
        Math.random() < 0.5 ? 0x38bdf8 : 0xf59e0b,
        0.35,
        0.05,
        0.24,
      );
    }

    // Suspension spring-damper reaction to road crests/dips, asphalt micro-bumps, rumble curbs & weight transfer
    const speedRatio = THREE.MathUtils.clamp(absSpeed / r.preset.topSpeed, 0, 1.25);

    const stepTravel = Math.max(0.15, absSpeed * safeDt);
    const roadSlope = THREE.MathUtils.clamp((r.pos.y - r.prevTrackY) / stepTravel, -0.35, 0.35);
    const slopeDelta = absSpeed > 3 ? roadSlope - r.prevTrackSlope : 0;
    r.prevTrackY = r.pos.y;
    r.prevTrackSlope = THREE.MathUtils.damp(r.prevTrackSlope, roadSlope, 14, safeDt);

    r.bumpPhase += absSpeed * safeDt;
    const tarmacRipple =
      (Math.sin(r.bumpPhase * 0.78) * 0.65 + Math.sin(r.bumpPhase * 1.97) * 0.35) *
      speedRatio *
      0.0095;
    const onCurb = Math.abs(r.lateralOffset) > this.track.halfWidth - 0.38 && absSpeed > 6;
    const curbRumble = onCurb ? Math.sin(r.bumpPhase * 7.2) * 0.022 : 0;
    const curbRollJitter = onCurb ? Math.sign(r.lateralOffset) * Math.sin(r.bumpPhase * 7.2) * 0.012 : 0;

    // Subtle aero downforce squat at high speed + spring-damper vertical heave
    const aeroSquat = -0.016 * speedRatio * speedRatio;
    const targetHeave = aeroSquat + tarmacRipple + curbRumble;
    const crestImpulse = THREE.MathUtils.clamp(-slopeDelta * absSpeed * 0.22, -0.45, 0.45);
    r.suspHeaveVel += (132 * (targetHeave - r.suspHeave) - 16 * r.suspHeaveVel + crestImpulse) * safeDt;
    r.suspHeave = THREE.MathUtils.clamp(r.suspHeave + r.suspHeaveVel * safeDt, -0.055, 0.055);

    // Longitudinal acceleration weight transfer (squat on throttle, dive on brake) + cornering roll
    const cornerRoll = -steerInput * (absSpeed / 68) * 0.075 - lateralSpeed * 0.0032;
    const rollTarget = THREE.MathUtils.clamp(cornerRoll + curbRollJitter, -0.095, 0.095);
    const accelPitch = THREE.MathUtils.clamp(-longAccel * 0.0011, -0.032, 0.038);
    const brakeDive = brake > 0 ? 0.028 * brake : 0;
    const pitchTarget = THREE.MathUtils.clamp(accelPitch + brakeDive + slopeDelta * 0.35, -0.048, 0.052);

    // True 1:1 rolling kinematics (avg tire radius ~0.367m)
    r.wheelSpin += (forwardSpeed * dt) / 0.367;
    r.rig.brakeLightMat.emissiveIntensity =
      brake > 0 ? 4.8 : 0.28 + this.headlightFactor * 1.35;

    for (const flame of r.rig.nitroFlames) {
      flame.visible = boostActive;
      if (boostActive) {
        flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      }
    }

    this.syncCarTransform(r, rollTarget, pitchTarget, visualDriftOffset, safeDt);
  }

  private syncCarTransform(
    r: RacerAgent,
    roll: number,
    pitch: number,
    visualYawSlip = 0,
    dt = 0.016,
  ): void {
    r.rig.root.position.copy(r.pos);
    r.rig.root.rotation.set(0, r.heading + visualYawSlip, 0);
    r.rig.bodyGroup.position.y = r.suspHeave;
    r.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(r.rig.bodyGroup.rotation.z, roll, 11, dt);
    r.rig.bodyGroup.rotation.x = THREE.MathUtils.damp(r.rig.bodyGroup.rotation.x, pitch, 11, dt);

    r.rig.frontLeftSteer.rotation.y = r.steerAngle;
    r.rig.frontRightSteer.rotation.y = r.steerAngle;
    for (const w of r.rig.wheelMeshes) {
      w.rotation.x = r.wheelSpin;
    }
  }

  private resolveCarCollisions(): void {
    const minDist = 2.75;
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.0001 && dSq < minDist * minDist) {
          const dist = Math.sqrt(dSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (minDist - dist) * 0.5;

          a.pos.x -= nx * overlap;
          a.pos.z -= nz * overlap;
          b.pos.x += nx * overlap;
          b.pos.z += nz * overlap;

          const relVx = b.velX - a.velX;
          const relVz = b.velZ - a.velZ;
          const sepVel = relVx * nx + relVz * nz;
          if (sepVel < 0) {
            const impulse = -sepVel * 0.65;
            a.velX -= nx * impulse;
            a.velZ -= nz * impulse;
            b.velX += nx * impulse;
            b.velZ += nz * impulse;

            if (a.isPlayer || b.isPlayer) {
              const impact = Math.min(1, Math.abs(sepVel) / 18);
              if (impact > 0.2) {
                this.audio.playCollision(impact);
                this.shakeIntensity = Math.min(0.6, this.shakeIntensity + impact * 0.35);
                this.hitstopTimer = 0.035;
                this.spawnSparks((a.pos.x + b.pos.x) * 0.5, a.pos.y + 0.6, (a.pos.z + b.pos.z) * 0.5, 8);
              }
            }
          }
        }
      }
    }
  }

  private spawnSparks(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.spawn(
        x,
        y,
        z,
        (Math.random() - 0.5) * 14,
        2 + Math.random() * 6,
        (Math.random() - 0.5) * 14,
        Math.random() < 0.5 ? 0xfbbf24 : 0xf97316,
        0.32,
        0.05,
        0.32,
      );
    }
  }

  private updateStandings(): void {
    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    // Store position implicitly via sorted order when building HUD
    void sorted;
  }

  private updateCamera(dt: number): void {
    const player = this.racers[0];
    if (!player) return;

    if (this.phase === 'title') {
      this.titleCamAngle += dt * 0.24;
      const radius = 8.6;
      const ox = Math.cos(this.titleCamAngle) * radius;
      const oz = Math.sin(this.titleCamAngle) * radius;
      _camTargetPos.set(player.pos.x + ox, player.pos.y + 2.65, player.pos.z + oz);
      _camLookTarget.set(player.pos.x, player.pos.y + 0.72, player.pos.z);

      this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-4.5 * dt));
      this.camera.lookAt(_camLookTarget);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 4, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const fx = Math.sin(player.heading);
    const fz = Math.cos(player.heading);
    const speed = Math.hypot(player.velX, player.velZ);

    let distBack = 9.4;
    let heightUp = 3.7;
    let lookAhead = 14;
    let baseFov = 62;

    if (this.cameraMode === 'far') {
      distBack = 13.5;
      heightUp = 5.2;
      lookAhead = 18;
      baseFov = 64;
    } else if (this.cameraMode === 'hood') {
      distBack = -0.35;
      heightUp = 1.48;
      lookAhead = 24;
      baseFov = 70;
    }

    _stdCamPos.set(
      player.pos.x - fx * distBack,
      player.pos.y + heightUp,
      player.pos.z - fz * distBack,
    );
    _stdLookTarget.set(
      player.pos.x + fx * lookAhead,
      player.pos.y + (this.cameraMode === 'hood' ? 1.15 : 1.3),
      player.pos.z + fz * lookAhead,
    );

    // 360-degree horizontal orbit around the moving car (never affects car physics/heading)
    this.orbitYawCurrent = THREE.MathUtils.damp(this.orbitYawCurrent, this.orbitYawTarget, 16, dt);
    if (!this.orbit360Enabled && Math.abs(this.orbitYawTarget) < 0.001 && Math.abs(this.orbitYawCurrent) < 0.004) {
      this.orbitYawCurrent = 0;
    }

    const orbitEngaged = this.orbit360Enabled || Math.abs(this.orbitYawCurrent) > 0.004;
    this.orbitBlend = THREE.MathUtils.damp(this.orbitBlend, orbitEngaged ? 1 : 0, 11, dt);
    if (!orbitEngaged && this.orbitBlend < 0.002) {
      this.orbitBlend = 0;
    }

    const dampLambda = this.cameraMode === 'hood' ? 28 : 11;
    const stdDampedX = THREE.MathUtils.damp(this.camera.position.x, _stdCamPos.x, dampLambda, dt);
    const stdDampedY = THREE.MathUtils.damp(this.camera.position.y, _stdCamPos.y, dampLambda, dt);
    const stdDampedZ = THREE.MathUtils.damp(this.camera.position.z, _stdCamPos.z, dampLambda, dt);

    if (this.orbitBlend > 0.001) {
      const orbitRadius = this.cameraMode === 'far' ? 11.6 : 8.4;
      const orbitHeight = this.cameraMode === 'far' ? 4.3 : 3.05;
      const orbitAngle = player.heading + this.orbitYawCurrent;
      const ox = Math.sin(orbitAngle);
      const oz = Math.cos(orbitAngle);

      _orbitCamPos.set(
        player.pos.x - ox * orbitRadius,
        player.pos.y + orbitHeight,
        player.pos.z - oz * orbitRadius,
      );
      _orbitLookTarget.set(player.pos.x, player.pos.y + 0.95, player.pos.z);

      // Lock XZ offset smoothly relative to the moving car so front-view camera never clips at high speed
      const orbitDampedY = THREE.MathUtils.damp(this.camera.position.y, _orbitCamPos.y, 14, dt);
      this.camera.position.x = THREE.MathUtils.lerp(stdDampedX, _orbitCamPos.x, this.orbitBlend);
      this.camera.position.y = THREE.MathUtils.lerp(stdDampedY, orbitDampedY, this.orbitBlend);
      this.camera.position.z = THREE.MathUtils.lerp(stdDampedZ, _orbitCamPos.z, this.orbitBlend);
      _camLookTarget.lerpVectors(_stdLookTarget, _orbitLookTarget, this.orbitBlend);
    } else {
      this.camera.position.set(stdDampedX, stdDampedY, stdDampedZ);
      _camLookTarget.copy(_stdLookTarget);
    }

    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 0.45;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.35;
    }

    this.camera.lookAt(_camLookTarget);

    // Dynamic FOV widening with speed & nitro boost
    const speedFovBoost = THREE.MathUtils.clamp((speed / player.preset.topSpeed) * 11, 0, 14);
    const nitroFovBoost = player.boostTimer > 0 ? 5 : 0;
    const effectiveBaseFov = THREE.MathUtils.lerp(baseFov, 60, this.orbitBlend);
    const targetFov = effectiveBaseFov + speedFovBoost + nitroFovBoost;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();
  }

  private computeRpm(speed: number, topSpeed: number): { rpm: number; gear: number } {
    const norm = THREE.MathUtils.clamp(speed / (topSpeed * 1.15), 0, 1);
    const gearFloat = norm * 5.6;
    const gear = Math.min(6, Math.max(1, Math.floor(gearFloat) + 1));
    const gearMin = (gear - 1) / 6;
    const gearMax = gear / 6;
    const withinGear = THREE.MathUtils.clamp((norm - gearMin) / (gearMax - gearMin), 0.15, 0.98);
    return { rpm: withinGear, gear };
  }

  private emitHud(): void {
    const player = this.racers[0];
    if (!player) return;

    const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
    const playerPos = sorted.findIndex((r) => r.isPlayer) + 1;

    const speed = Math.hypot(player.velX, player.velZ);
    const speedKmh = Math.round(speed * 3.6);
    const { rpm, gear } = this.computeRpm(speed, player.preset.topSpeed);

    // Wrong-way check (Race Mode only — Free Drive permits exploring in any direction)
    const proj = this.track.projectOntoTrack(player.pos, player.sampleIndex);
    const fx = Math.sin(player.heading);
    const fz = Math.cos(player.heading);
    const align = fx * proj.tangent.x + fz * proj.tangent.z;
    const wrongWay = this.mode === 'race' && this.phase === 'racing' && speed > 8 && align < -0.35;

    const minimapCars = this.racers.map((r) => {
      const m = this.track.worldToMinimap(r.pos.x, r.pos.z);
      return {
        id: r.id,
        x: m.x,
        y: m.y,
        isPlayer: r.isPlayer,
        color: r.preset.hexPrimary,
      };
    });

    const standings: RaceStanding[] = sorted.map((r, i) => ({
      id: r.id,
      name: r.name,
      carName: r.carName,
      isPlayer: r.isPlayer,
      position: i + 1,
      totalTimeMs: r.totalTimeMs,
      bestLapMs: r.bestLapMs,
      finished: r.finished,
      color: r.preset.hexPrimary,
    }));

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      mapId: this.currentMapId,
      speedKmh,
      rpm,
      gear,
      nitro: Math.round(player.nitro),
      driftCharge: Math.round(player.driftCharge),
      isDrifting: player.isDrifting,
      boostActive: player.boostTimer > 0,
      lap: player.lap,
      totalLaps: TOTAL_LAPS,
      position: playerPos,
      totalCars: this.racers.length,
      lapTimeMs: this.phase === 'racing' ? Math.max(0, this.raceElapsedMs - player.lapStartMs) : 0,
      bestLapMs: player.bestLapMs,
      totalTimeMs: this.raceElapsedMs,
      distanceMeters: Math.round(this.freeDriveDistanceMeters),
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      wrongWay,
      lapBanner: this.lapBanner,
      cameraMode: this.cameraMode,
      orbit360Active: this.orbit360Enabled,
      cameraRotated:
        Math.abs(this.orbitYawTarget) > 0.02 || Math.abs(this.orbitYawCurrent) > 0.02,
      atmosphere: { ...this.atmosphere },
      minimapCars,
      standings,
    });
  }

  public getMinimapPathPoints(): Array<{ x: number; y: number }> {
    return this.track.minimapPoints;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);

    this.clearRacers();
    this.track.dispose();
    this.textures.dispose();
    this.skidMarks.dispose();
    this.tireSmoke.dispose();
    this.particles.dispose();
    this.rainLines.geometry.dispose();
    this.rainMat.dispose();
    this.skyDome.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.envRT?.dispose();
    this.audio.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
