import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KaifLogo } from './components/KaifBrand';
import { MapSelectModal } from './components/MapSelectModal';
import { FinishModal, PauseModal } from './components/RaceModals';
import { RaceHud } from './components/RaceHud';
import { TitleOverlay } from './components/TitleOverlay';
import { RaceEngine } from './game/RaceEngine';
import {
  loadPreferencesFromIndexedDB,
  loadPreferencesSync,
  OfflineGamePreferences,
  savePreferencesOffline,
} from './game/storage';
import {
  AtmosphereConfig,
  CAR_PRESETS,
  CarPreset,
  HudTelemetry,
  MAP_PRESETS,
  MapId,
  TouchInputState,
} from './game/types';

const INITIAL_HUD: HudTelemetry = {
  phase: 'title',
  mode: 'race',
  mapId: 'valley',
  speedKmh: 0,
  rpm: 0.15,
  gear: 1,
  nitro: 100,
  driftCharge: 0,
  isDrifting: false,
  boostActive: false,
  lap: 1,
  totalLaps: 3,
  position: 4,
  totalCars: 4,
  lapTimeMs: 0,
  bestLapMs: null,
  totalTimeMs: 0,
  distanceMeters: 0,
  countdownValue: 3,
  wrongWay: false,
  lapBanner: null,
  cameraMode: 'chase',
  orbit360Active: false,
  cameraRotated: false,
  atmosphere: { timeOfDay: 'daylight', rain: false },
  minimapCars: [],
  standings: [],
};

export default function App() {
  const initialPrefsRef = useRef<OfflineGamePreferences | null>(null);
  if (!initialPrefsRef.current) {
    initialPrefsRef.current = loadPreferencesSync();
  }
  const initialPrefs = initialPrefsRef.current;

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const prefsRef = useRef<OfflineGamePreferences>(initialPrefs);

  const [hud, setHud] = useState<HudTelemetry>(() => ({
    ...INITIAL_HUD,
    mapId: initialPrefs.selectedMapId,
    atmosphere: { ...initialPrefs.atmosphere },
  }));
  const [selectedPreset, setSelectedPreset] = useState<CarPreset>(
    () => CAR_PRESETS.find((c) => c.id === initialPrefs.selectedCarId) ?? CAR_PRESETS[0],
  );
  const [selectedMapId, setSelectedMapId] = useState<MapId>(initialPrefs.selectedMapId);
  const [showMapSelect, setShowMapSelect] = useState(false);
  const [minimapPoints, setMinimapPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [muted, setMuted] = useState(initialPrefs.muted);
  const [bootPhase, setBootPhase] = useState<'loading' | 'fading' | 'done'>('loading');

  const selectedMap = useMemo(
    () => MAP_PRESETS.find((m) => m.id === selectedMapId) ?? MAP_PRESETS[0],
    [selectedMapId],
  );

  const persistPrefs = useCallback((updater: (prev: OfflineGamePreferences) => OfflineGamePreferences) => {
    const next = updater(prefsRef.current);
    prefsRef.current = next;
    savePreferencesOffline(next);
  }, []);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const prefs = prefsRef.current;
    const startPreset = CAR_PRESETS.find((c) => c.id === prefs.selectedCarId) ?? CAR_PRESETS[0];

    const engine = new RaceEngine(
      mountEl,
      (nextHud) => {
        setHud(nextHud);
        if (nextHud.bestLapMs !== null && Number.isFinite(nextHud.bestLapMs)) {
          const prevBest = prefsRef.current.bestLaps[nextHud.mapId];
          if (prevBest === undefined || nextHud.bestLapMs < prevBest) {
            persistPrefs((cur) => ({
              ...cur,
              bestLaps: { ...cur.bestLaps, [nextHud.mapId]: nextHud.bestLapMs! },
            }));
          }
        }
      },
      {
        preset: startPreset,
        mapId: prefs.selectedMapId,
        atmosphere: prefs.atmosphere,
        muted: prefs.muted,
      },
    );
    engineRef.current = engine;
    setMinimapPoints(engine.getMinimapPathPoints());

    let cancelled = false;
    void loadPreferencesFromIndexedDB().then((idbPrefs) => {
      if (cancelled || !idbPrefs) return;
      const cur = prefsRef.current;
      const merged: OfflineGamePreferences = {
        ...idbPrefs,
        bestLaps: { ...idbPrefs.bestLaps, ...cur.bestLaps },
      };
      // Prefer IndexedDB when localStorage was empty on first launch of restored offline DB
      const hasLocalDiff =
        idbPrefs.selectedCarId !== cur.selectedCarId ||
        idbPrefs.selectedMapId !== cur.selectedMapId ||
        idbPrefs.muted !== cur.muted ||
        idbPrefs.atmosphere.timeOfDay !== cur.atmosphere.timeOfDay ||
        idbPrefs.atmosphere.rain !== cur.atmosphere.rain;

      if (!window.localStorage.getItem('apex_velocity_offline_prefs_v1') && hasLocalDiff) {
        prefsRef.current = merged;
        const idbPreset = CAR_PRESETS.find((c) => c.id === merged.selectedCarId) ?? CAR_PRESETS[0];
        setSelectedPreset(idbPreset);
        setSelectedMapId(merged.selectedMapId);
        setMuted(merged.muted);
        engine.selectCarPreset(idbPreset);
        engine.selectMap(merged.selectedMapId);
        engine.setAtmosphere(merged.atmosphere);
        engine.setMuted(merged.muted);
        setMinimapPoints(engine.getMinimapPathPoints());
        savePreferencesOffline(merged);
      }
    });

    const fadeTimer = window.setTimeout(() => setBootPhase('fading'), 750);
    const doneTimer = window.setTimeout(() => setBootPhase('done'), 1100);

    return () => {
      cancelled = true;
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
      engine.dispose();
      engineRef.current = null;
    };
  }, [persistPrefs]);

  const handleSelectPreset = useCallback(
    (preset: CarPreset) => {
      setSelectedPreset(preset);
      engineRef.current?.selectCarPreset(preset);
      persistPrefs((cur) => ({ ...cur, selectedCarId: preset.id }));
    },
    [persistPrefs],
  );

  const handleSelectMap = useCallback(
    (mapId: MapId) => {
      setSelectedMapId(mapId);
      const engine = engineRef.current;
      if (engine) {
        engine.selectMap(mapId);
        setMinimapPoints(engine.getMinimapPathPoints());
      }
      persistPrefs((cur) => ({ ...cur, selectedMapId: mapId }));
    },
    [persistPrefs],
  );

  const handleStartRace = useCallback(() => {
    setShowMapSelect(false);
    engineRef.current?.startRace();
  }, []);

  const handleStartFreeDrive = useCallback(() => {
    setShowMapSelect(false);
    engineRef.current?.startFreeDrive();
  }, []);

  const handleLaunchRaceForMap = useCallback(
    (mapId: MapId) => {
      handleSelectMap(mapId);
      setShowMapSelect(false);
      engineRef.current?.startRace();
    },
    [handleSelectMap],
  );

  const handleLaunchFreeDriveForMap = useCallback(
    (mapId: MapId) => {
      handleSelectMap(mapId);
      setShowMapSelect(false);
      engineRef.current?.startFreeDrive();
    },
    [handleSelectMap],
  );

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleExitToTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCamera();
  }, []);

  const handleToggleOrbit360 = useCallback(() => {
    engineRef.current?.toggleOrbit360();
  }, []);

  const handleRotateOrbit360 = useCallback((deltaRad: number) => {
    engineRef.current?.rotateCameraOrbit(deltaRad);
  }, []);

  const handleResetOrbit360 = useCallback(() => {
    engineRef.current?.resetCameraOrbit();
  }, []);

  const handleToggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const nextMuted = !engine.isMuted();
    engine.setMuted(nextMuted);
    setMuted(nextMuted);
    persistPrefs((cur) => ({ ...cur, muted: nextMuted }));
  }, [persistPrefs]);

  const handleTouchChange = useCallback((partial: Partial<TouchInputState>) => {
    engineRef.current?.setTouchInput(partial);
  }, []);

  const handleSetAtmosphere = useCallback(
    (partial: Partial<AtmosphereConfig>) => {
      engineRef.current?.setAtmosphere(partial);
      persistPrefs((cur) => ({
        ...cur,
        atmosphere: { ...cur.atmosphere, ...partial },
      }));
    },
    [persistPrefs],
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0B0E14]">
      {/* Isolated WebGL canvas container so React HUD updates never tear down the scene */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {hud.phase === 'title' && !showMapSelect && (
        <TitleOverlay
          selectedPreset={selectedPreset}
          onSelectPreset={handleSelectPreset}
          selectedMap={selectedMap}
          onOpenMapSelect={() => setShowMapSelect(true)}
          atmosphere={hud.atmosphere}
          onSetAtmosphere={handleSetAtmosphere}
          onStartRace={handleStartRace}
          onStartFreeDrive={handleStartFreeDrive}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {hud.phase === 'title' && showMapSelect && (
        <MapSelectModal
          selectedMapId={selectedMapId}
          onSelectMap={handleSelectMap}
          onStartRace={handleLaunchRaceForMap}
          onStartFreeDrive={handleLaunchFreeDriveForMap}
          onClose={() => setShowMapSelect(false)}
        />
      )}

      {(hud.phase === 'countdown' || hud.phase === 'racing' || hud.phase === 'paused') && (
        <RaceHud
          hud={hud}
          minimapPoints={minimapPoints}
          muted={muted}
          onToggleMute={handleToggleMute}
          onCycleCamera={handleCycleCamera}
          onToggleOrbit360={handleToggleOrbit360}
          onRotateOrbit360={handleRotateOrbit360}
          onResetOrbit360={handleResetOrbit360}
          onPause={handleTogglePause}
          onTouchChange={handleTouchChange}
        />
      )}

      {hud.phase === 'paused' && (
        <PauseModal
          mode={hud.mode}
          atmosphere={hud.atmosphere}
          onSetAtmosphere={handleSetAtmosphere}
          onResume={handleTogglePause}
          onRestart={hud.mode === 'freedrive' ? handleStartFreeDrive : handleStartRace}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {hud.phase === 'finished' && (
        <FinishModal
          hud={hud}
          onRestart={handleStartRace}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {bootPhase !== 'done' && (
        <div
          className={`absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0B0E14] px-6 transition-opacity duration-350 ${
            bootPhase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="kaif-enter flex flex-col items-center text-center space-y-6">
            <KaifLogo size="lg" showStudioSubtitle />
            <div className="w-56 h-1 rounded-full bg-slate-800 overflow-hidden">
              <div className="kaif-load-bar h-full w-full bg-gradient-to-r from-amber-400 to-red-500 origin-left" />
            </div>
            <div className="text-xs tracking-[0.24em] uppercase text-slate-400">
              Created by <span className="text-white font-display font-semibold">KAIF</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
