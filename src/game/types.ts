import valleyPreviewUrl from '../assets/images/valley_circuit_preview_1796061993828.jpg';
import mountainPreviewUrl from '../assets/images/mountain_valley_preview_1796061993657.jpg';
import coastalPreviewUrl from '../assets/images/coastal_highway_preview_1796061994946.jpg';

export type GamePhase = 'title' | 'countdown' | 'racing' | 'paused' | 'finished';

export type GameMode = 'race' | 'freedrive';

export type MapId = 'valley' | 'mountain' | 'coastal';

export type CameraMode = 'chase' | 'far' | 'hood';

export type TimeOfDay = 'daylight' | 'sunset' | 'night';

export interface AtmosphereConfig {
  timeOfDay: TimeOfDay;
  rain: boolean;
}

export interface MapPreset {
  id: MapId;
  name: string;
  subtitle: string;
  badge: string;
  lengthLabel: string;
  difficulty: string;
  previewUrl: string;
  highlights: string[];
}

export const MAP_PRESETS: MapPreset[] = [
  {
    id: 'valley',
    name: 'Valley Circuit',
    subtitle: 'Alpine GT Loop & Village Straights',
    badge: 'MAP 01 · CLASSIC',
    lengthLabel: '1.52 km',
    difficulty: 'Balanced',
    previewUrl: valleyPreviewUrl,
    highlights: ['Sweeping GT Curves', 'Roadside Village & Cafes', 'Balanced Elevation'],
  },
  {
    id: 'mountain',
    name: 'Mountain Valley',
    subtitle: 'Gorge Viaduct Bridge & Alpine Rock Tunnel',
    badge: 'MAP 02 · NEW',
    lengthLabel: '1.84 km',
    difficulty: 'Technical',
    previewUrl: mountainPreviewUrl,
    highlights: ['Canyon Viaduct Bridge', 'Lit Mountain Tunnel', 'Dense Pine Forest'],
  },
  {
    id: 'coastal',
    name: 'Coastal Highway',
    subtitle: 'Oceanfront Boulevard, Beaches & Palms',
    badge: 'MAP 03 · NEW',
    lengthLabel: '1.92 km',
    difficulty: 'High Speed',
    previewUrl: coastalPreviewUrl,
    highlights: ['Turquoise Ocean Coast', 'Sandy Beaches & Palms', 'Coastal Headland Bends'],
  },
];

export interface CarPreset {
  id: string;
  name: string;
  subtitle: string;
  primaryColor: number;
  accentColor: number;
  hexPrimary: string;
  hexAccent: string;
  topSpeed: number; // m/s
  accel: number; // m/s^2
  handling: number; // steering multiplier
  nitroCapacity: number; // seconds-equivalent
  statSpeed: number; // 1-100 display
  statHandling: number; // 1-100 display
  statNitro: number; // 1-100 display
}

export const CAR_PRESETS: CarPreset[] = [
  {
    id: 'rosso',
    name: 'Valkyrie Supersport',
    subtitle: 'McLaren-Inspired Aero Spec',
    primaryColor: 0xf97316,
    accentColor: 0x0f172a,
    hexPrimary: '#F97316',
    hexAccent: '#0F172A',
    topSpeed: 77,
    accel: 35,
    handling: 1.05,
    nitroCapacity: 100,
    statSpeed: 90,
    statHandling: 88,
    statNitro: 85,
  },
  {
    id: 'cobalt',
    name: 'Shelby GT Muscle',
    subtitle: 'American V8 Striped Spec',
    primaryColor: 0x1d4ed8,
    accentColor: 0xffffff,
    hexPrimary: '#1D4ED8',
    hexAccent: '#FFFFFF',
    topSpeed: 75,
    accel: 37,
    handling: 1.0,
    nitroCapacity: 100,
    statSpeed: 88,
    statHandling: 82,
    statNitro: 90,
  },
  {
    id: 'solaris',
    name: 'GT3 Track Legend',
    subtitle: 'High-Downforce Track Wing',
    primaryColor: 0xf8fafc,
    accentColor: 0x22c55e,
    hexPrimary: '#F8FAFC',
    hexAccent: '#22C55E',
    topSpeed: 78,
    accel: 34,
    handling: 1.15,
    nitroCapacity: 100,
    statSpeed: 94,
    statHandling: 98,
    statNitro: 88,
  },
];

export interface MinimapCarDot {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  isPlayer: boolean;
  color: string;
}

export interface RaceStanding {
  id: string;
  name: string;
  carName: string;
  isPlayer: boolean;
  position: number;
  totalTimeMs: number | null;
  bestLapMs: number | null;
  finished: boolean;
  color: string;
}

export interface HudTelemetry {
  phase: GamePhase;
  mode: GameMode;
  mapId: MapId;
  speedKmh: number;
  rpm: number; // 0..1
  gear: number; // 1..6
  nitro: number; // 0..100
  driftCharge: number; // 0..100
  isDrifting: boolean;
  boostActive: boolean;
  lap: number;
  totalLaps: number;
  position: number;
  totalCars: number;
  lapTimeMs: number;
  bestLapMs: number | null;
  totalTimeMs: number;
  distanceMeters: number;
  countdownValue: number; // 3, 2, 1, 0 ("GO!")
  wrongWay: boolean;
  lapBanner: string | null;
  cameraMode: CameraMode;
  orbit360Active: boolean;
  cameraRotated: boolean;
  atmosphere: AtmosphereConfig;
  minimapCars: MinimapCarDot[];
  standings: RaceStanding[];
}

export interface TouchInputState {
  left: boolean;
  right: boolean;
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  nitro: boolean;
}
