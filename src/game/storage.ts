import { AtmosphereConfig, CAR_PRESETS, MAP_PRESETS, MapId } from './types';

export interface OfflineGamePreferences {
  selectedCarId: string;
  selectedMapId: MapId;
  muted: boolean;
  atmosphere: AtmosphereConfig;
  bestLaps: Partial<Record<MapId, number>>;
}

const STORAGE_KEY = 'apex_velocity_offline_prefs_v1';
const IDB_NAME = 'apex-velocity-offline-db';
const IDB_VERSION = 1;
const IDB_STORE = 'settings';
const IDB_RECORD_KEY = 'player-prefs';

export const DEFAULT_OFFLINE_PREFS: OfflineGamePreferences = {
  selectedCarId: CAR_PRESETS[0].id,
  selectedMapId: 'valley',
  muted: false,
  atmosphere: { timeOfDay: 'daylight', rain: false },
  bestLaps: {},
};

function sanitizePrefs(raw: unknown): OfflineGamePreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_OFFLINE_PREFS, atmosphere: { ...DEFAULT_OFFLINE_PREFS.atmosphere }, bestLaps: {} };
  }
  const obj = raw as Record<string, unknown>;
  const validCar = CAR_PRESETS.some((c) => c.id === obj.selectedCarId)
    ? (obj.selectedCarId as string)
    : DEFAULT_OFFLINE_PREFS.selectedCarId;
  const validMap = MAP_PRESETS.some((m) => m.id === obj.selectedMapId)
    ? (obj.selectedMapId as MapId)
    : DEFAULT_OFFLINE_PREFS.selectedMapId;
  const muted = typeof obj.muted === 'boolean' ? obj.muted : false;

  const atmoRaw = (obj.atmosphere && typeof obj.atmosphere === 'object'
    ? obj.atmosphere
    : {}) as Record<string, unknown>;
  const timeOfDay =
    atmoRaw.timeOfDay === 'daylight' || atmoRaw.timeOfDay === 'sunset' || atmoRaw.timeOfDay === 'night'
      ? atmoRaw.timeOfDay
      : 'daylight';
  const rain = typeof atmoRaw.rain === 'boolean' ? atmoRaw.rain : false;

  const bestLaps: Partial<Record<MapId, number>> = {};
  if (obj.bestLaps && typeof obj.bestLaps === 'object') {
    const bl = obj.bestLaps as Record<string, unknown>;
    for (const m of MAP_PRESETS) {
      const v = bl[m.id];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        bestLaps[m.id] = v;
      }
    }
  }

  return {
    selectedCarId: validCar,
    selectedMapId: validMap,
    muted,
    atmosphere: { timeOfDay, rain },
    bestLaps,
  };
}

export function loadPreferencesSync(): OfflineGamePreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return sanitizePrefs(null);
    return sanitizePrefs(JSON.parse(raw));
  } catch {
    return sanitizePrefs(null);
  }
}

function openPrefsDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof window === 'undefined' || !('indexedDB' in window)) {
        resolve(null);
        return;
      }
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadPreferencesFromIndexedDB(): Promise<OfflineGamePreferences | null> {
  const db = await openPrefsDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_RECORD_KEY);
      getReq.onsuccess = () => {
        db.close();
        if (getReq.result) {
          resolve(sanitizePrefs(getReq.result));
        } else {
          resolve(null);
        }
      };
      getReq.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export function savePreferencesOffline(prefs: OfflineGamePreferences): void {
  const clean = sanitizePrefs(prefs);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
  void openPrefsDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(clean, IDB_RECORD_KEY);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
    }
  });
}
