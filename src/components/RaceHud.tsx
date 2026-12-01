import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Orbit, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { HudTelemetry, MAP_PRESETS, TouchInputState } from '../game/types';
import { KaifLogo } from './KaifBrand';
import { RacingSpeedometer } from './RacingSpeedometer';

interface RaceHudProps {
  hud: HudTelemetry;
  minimapPoints: Array<{ x: number; y: number }>;
  muted: boolean;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onToggleOrbit360: () => void;
  onRotateOrbit360: (deltaRad: number) => void;
  onResetOrbit360: () => void;
  onPause: () => void;
  onTouchChange: (partial: Partial<TouchInputState>) => void;
}

export function formatRaceTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '--:--.--';
  const totalSeconds = ms / 1000;
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function ordinalSuffix(pos: number): string {
  if (pos === 1) return 'ST';
  if (pos === 2) return 'ND';
  if (pos === 3) return 'RD';
  return 'TH';
}

export const RaceHud: React.FC<RaceHudProps> = ({
  hud,
  minimapPoints,
  muted,
  onToggleMute,
  onCycleCamera,
  onToggleOrbit360,
  onRotateOrbit360,
  onResetOrbit360,
  onPause,
  onTouchChange,
}) => {
  const dragPointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef(0);
  const dragLastXRef = useRef(0);
  const dragMovedRef = useRef(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showMobileControls, setShowMobileControls] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const hasTouch = 
          ('ontouchstart' in window) ||
          (navigator.maxTouchPoints > 0) ||
          window.matchMedia('(pointer: coarse)').matches ||
          /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        
        const isMobileSize = width <= 1366 || height <= 900;
        setShowMobileControls(isMobileSize || hasTouch);
      }
    });

    observer.observe(el);

    const fallbackCheck = () => {
      const width = el.clientWidth || window.innerWidth;
      const height = el.clientHeight || window.innerHeight;
      const hasTouch = 
        ('ontouchstart' in window) ||
        (navigator.maxTouchPoints > 0) ||
        window.matchMedia('(pointer: coarse)').matches;
      setShowMobileControls((width <= 1366 || height <= 900) || hasTouch);
    };

    fallbackCheck();
    window.addEventListener('resize', fallbackCheck);
    window.addEventListener('orientationchange', fallbackCheck);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fallbackCheck);
      window.removeEventListener('orientationchange', fallbackCheck);
    };
  }, []);

  const canDragCamera = hud.phase === 'countdown' || hud.phase === 'racing';
  const orbitHighlighted = hud.orbit360Active || hud.cameraRotated;

  useEffect(() => {
    if (!canDragCamera) {
      dragPointerIdRef.current = null;
      dragMovedRef.current = false;
    }
  }, [canDragCamera]);

  const handleCameraPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canDragCamera) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (dragPointerIdRef.current !== null) return;
      dragPointerIdRef.current = e.pointerId;
      dragStartXRef.current = e.clientX;
      dragLastXRef.current = e.clientX;
      dragMovedRef.current = false;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    },
    [canDragCamera],
  );

  const handleCameraPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!canDragCamera || dragPointerIdRef.current !== e.pointerId) return;
      const dx = e.clientX - dragLastXRef.current;
      dragLastXRef.current = e.clientX;
      if (!dragMovedRef.current && Math.abs(e.clientX - dragStartXRef.current) > 4) {
        dragMovedRef.current = true;
      }
      if (dragMovedRef.current || hud.orbit360Active) {
        const span = Math.max(420, Math.min(window.innerWidth * 0.85, 760));
        const deltaRad = -(dx / span) * (Math.PI * 2);
        if (Math.abs(deltaRad) > 0.0001) {
          onRotateOrbit360(deltaRad);
        }
      }
    },
    [canDragCamera, hud.orbit360Active, onRotateOrbit360],
  );

  const handleCameraPointerEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    dragPointerIdRef.current = null;
    dragMovedRef.current = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  }, []);

  const minimapPolyline = useMemo(
    () => minimapPoints.map((p) => `${(p.x * 100).toFixed(1)},${(p.y * 100).toFixed(1)}`).join(' '),
    [minimapPoints],
  );

  const activeMap = useMemo(
    () => MAP_PRESETS.find((m) => m.id === hud.mapId) ?? MAP_PRESETS[0],
    [hud.mapId],
  );

  return (
    <div ref={containerRef} className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-6">
      {/* Full-viewport 360-degree drag/swipe capture layer behind HUD buttons */}
      {canDragCamera && (
        <div
          aria-label="Drag or swipe horizontally to rotate camera 360 degrees"
          onPointerDown={handleCameraPointerDown}
          onPointerMove={handleCameraPointerMove}
          onPointerUp={handleCameraPointerEnd}
          onPointerCancel={handleCameraPointerEnd}
          className="absolute inset-0 z-0 pointer-events-auto touch-none select-none cursor-grab active:cursor-grabbing"
        />
      )}

      {/* Top Perimeter Bar */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        {/* Top-Left: Race Position/Lap/Timers OR Free Drive Mode Info + Mobile Telemetry Stacked Below */}
        <div className="flex flex-col gap-2 max-w-[280px] sm:max-w-none">
          {hud.mode === 'freedrive' ? (
            <div className="flex items-stretch gap-2.5 sm:gap-3 bg-[#0B0E14]/88 border border-emerald-400/30 rounded-lg px-3.5 py-2">
              <div className="flex flex-col justify-center pr-2.5 sm:pr-3 border-r border-white/10">
                <span className="text-[10px] uppercase tracking-widest text-emerald-400 font-semibold">
                  {activeMap.name}
                </span>
                <span className="font-display font-bold text-base sm:text-xl text-white leading-tight">
                  FREE DRIVE
                </span>
              </div>

              <div className="flex flex-col justify-center pr-2.5 sm:pr-3 border-r border-white/10">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Distance</span>
                <span className="font-display font-bold text-base sm:text-lg text-emerald-300 tabular-nums leading-tight">
                  {(hud.distanceMeters / 1000).toFixed(2)} km
                </span>
              </div>

              <div className="flex flex-col justify-center text-xs font-mono-tabular leading-snug">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Cruise</span>
                <span className="text-white">{formatRaceTime(hud.totalTimeMs)}</span>
              </div>
            </div>
          ) : (
            <div className="flex items-stretch gap-2.5 sm:gap-3 bg-[#0B0E14]/88 border border-white/12 rounded-lg px-3.5 py-2">
              <div className="flex items-baseline gap-0.5 pr-2.5 sm:pr-3 border-r border-white/10">
                <span className="font-display font-bold text-2xl sm:text-4xl text-amber-400 tabular-nums leading-none">
                  {hud.position}
                </span>
                <span className="font-display font-bold text-xs text-amber-300">
                  {ordinalSuffix(hud.position)}
                </span>
                <span className="text-xs text-slate-400 ml-1 font-mono-tabular">/{hud.totalCars}</span>
              </div>

              <div className="flex flex-col justify-center pr-2.5 sm:pr-3 border-r border-white/10">
                <span className="text-[10px] uppercase tracking-wider text-slate-400">Lap</span>
                <span className="font-display font-bold text-base sm:text-lg text-white tabular-nums leading-tight">
                  {hud.lap}/{hud.totalLaps}
                </span>
              </div>

              <div className="flex flex-col justify-center text-xs font-mono-tabular leading-snug">
                <div className="flex items-center justify-between gap-2.5">
                  <span className="text-slate-400">TIME</span>
                  <span className="text-white">{formatRaceTime(hud.lapTimeMs)}</span>
                </div>
                <div className="flex items-center justify-between gap-2.5">
                  <span className="text-slate-400">BEST</span>
                  <span className="text-sky-400">{formatRaceTime(hud.bestLapMs)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Mobile / Compact Racing Speedometer & Telemetry Strip */}
          {showMobileControls && (
            <div className="max-w-[304px] w-full">
              <RacingSpeedometer hud={hud} variant="compact" />
            </div>
          )}

          {showMobileControls && hud.phase === 'racing' && !hud.lapBanner && !hud.wrongWay && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B0E14]/85 border border-white/10 text-[9px] uppercase tracking-wider text-slate-300 w-fit">
              <span>Made by</span>
              <span className="text-amber-400 font-display font-semibold">KAIF</span>
            </div>
          )}
        </div>

        {/* Top-Right: Compact Minimap, Action Controls & 360° Camera Orbit Controls */}
        <div className="flex items-start gap-3">
          <div className="hidden sm:block w-24 h-24 rounded-lg bg-[#0B0E14]/85 border border-white/12 p-2">
            <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
              <polygon
                points={minimapPolyline}
                fill="none"
                stroke="#334155"
                strokeWidth="7"
                strokeLinejoin="round"
              />
              <polygon
                points={minimapPolyline}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              {hud.minimapCars.map((c) => (
                <circle
                  key={c.id}
                  cx={c.x * 100}
                  cy={c.y * 100}
                  r={c.isPlayer ? 4.8 : 3.4}
                  fill={c.isPlayer ? '#F59E0B' : c.color}
                  stroke="#0B0E14"
                  strokeWidth="1.5"
                />
              ))}
            </svg>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <div className="pointer-events-auto flex items-center gap-1.5 bg-[#0B0E14]/85 border border-white/12 rounded-lg p-1.5">
              <button
                type="button"
                onClick={onCycleCamera}
                title={`Camera: ${hud.cameraMode} (C)`}
                aria-label="Switch camera view"
                className="h-9 px-2.5 flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden md:inline uppercase">{hud.cameraMode}</span>
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                title={muted ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="h-9 w-9 flex items-center justify-center rounded-md text-slate-200 hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                title="Pause (Esc)"
                aria-label="Pause race"
                className="h-9 w-9 flex items-center justify-center rounded-md text-slate-200 hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            {/* Small 360° Camera & Quick Reset Controls */}
            <div className="pointer-events-auto flex items-center gap-1 bg-[#0B0E14]/85 border border-white/12 rounded-lg p-1">
              <button
                type="button"
                onClick={onToggleOrbit360}
                title={hud.orbit360Active ? 'Exit 360° camera view' : 'Toggle 360° camera rotation'}
                aria-label="Toggle 360 degree camera rotation"
                aria-pressed={orbitHighlighted}
                className={`h-8 px-2.5 flex items-center gap-1.5 rounded-md text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  orbitHighlighted
                    ? 'bg-amber-500/20 border border-amber-400/60 text-amber-300'
                    : 'text-slate-200 hover:bg-white/10 border border-transparent'
                }`}
              >
                <Orbit className="w-3.5 h-3.5" />
                <span>360°</span>
              </button>
              <button
                type="button"
                onClick={onResetOrbit360}
                disabled={!orbitHighlighted}
                title="Reset camera to driving view"
                aria-label="Reset camera to original driving view"
                className={`h-8 px-2 flex items-center gap-1 rounded-md text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  orbitHighlighted
                    ? 'bg-sky-500/20 border border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                    : 'text-slate-500 opacity-45 cursor-not-allowed border border-transparent'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {hud.orbit360Active && !hud.cameraRotated && canDragCamera && (
              <div className="pointer-events-none px-2 py-0.5 rounded bg-[#0B0E14]/80 border border-amber-400/30 text-[10px] font-medium text-amber-200 tracking-wide">
                Drag or swipe to rotate 360°
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Center-Top: Countdown / Lap Banner / Wrong Way Alert */}
      <div className="relative z-10 flex flex-col items-center justify-center pointer-events-none">
        {hud.phase === 'countdown' && (
          <div className="px-8 py-4 rounded-xl bg-[#0B0E14]/90 border border-amber-400/50 text-center">
            <div className="text-xs uppercase tracking-widest text-slate-400 mb-1">Grid Ready</div>
            <div className="font-display font-bold text-6xl sm:text-7xl text-amber-400 tabular-nums leading-none">
              {hud.countdownValue > 0 ? hud.countdownValue : 'GO!'}
            </div>
          </div>
        )}

        {hud.phase === 'racing' && hud.lapBanner && (
          <div className="px-6 py-2.5 rounded-lg bg-[#0B0E14]/88 border border-amber-400/60 font-display font-bold text-2xl sm:text-3xl tracking-wider text-amber-400">
            {hud.lapBanner}
          </div>
        )}

        {hud.wrongWay && (
          <div className="mt-3 px-5 py-2 rounded-lg bg-red-600/90 border border-red-300/60 font-display font-bold text-lg tracking-wider text-white">
            WRONG WAY
          </div>
        )}

      </div>

      {/* Telemetry moved to top-left */}

      {/* Bottom Perimeter: Touch Controls (mobile) & Tachometer/Speedometer (bottom-right) */}
      <div className="relative z-10 flex items-end justify-between gap-4">
        {/* Touch / Mobile Controls */}
        {showMobileControls && (
          <div className="pointer-events-auto flex items-center gap-2 touch-none select-none">
            <button
              type="button"
              onPointerDown={() => onTouchChange({ left: true })}
              onPointerUp={() => onTouchChange({ left: false })}
              onPointerLeave={() => onTouchChange({ left: false })}
              onPointerCancel={() => onTouchChange({ left: false })}
              className="w-13 h-13 sm:w-14 sm:h-14 rounded-lg bg-[#0B0E14]/85 border border-white/15 text-white font-display font-bold text-lg active:bg-amber-500 active:text-slate-950 touch-none select-none"
            >
              ◀
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchChange({ right: true })}
              onPointerUp={() => onTouchChange({ right: false })}
              onPointerLeave={() => onTouchChange({ right: false })}
              onPointerCancel={() => onTouchChange({ right: false })}
              className="w-13 h-13 sm:w-14 sm:h-14 rounded-lg bg-[#0B0E14]/85 border border-white/15 text-white font-display font-bold text-lg active:bg-amber-500 active:text-slate-950 touch-none select-none"
            >
              ▶
            </button>
          </div>
        )}

        {/* Desktop quiet control reminder + Made by KAIF watermark */}
        {!showMobileControls && (
          <div className="flex flex-col items-start gap-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#0B0E14]/65 border border-white/10 opacity-85">
              <KaifLogo size="sm" showStudioSubtitle={false} />
              <span aria-hidden="true" className="text-slate-600 text-xs">·</span>
              <span className="text-[11px] font-medium tracking-wide text-slate-300">
                Made by <span className="text-amber-400 font-display font-semibold">KAIF</span>
              </span>
            </div>
            <div className="text-xs text-slate-300/75 bg-[#0B0E14]/70 border border-white/10 rounded-md px-3 py-1.5">
              WASD / Arrows Drive · Space Drift · Shift Nitro
            </div>
          </div>
        )}

        <div className="flex items-end gap-3">
          {/* Touch Pedals & Nitro/Drift (Two-row layout) */}
          {showMobileControls && (
            <div className="pointer-events-auto flex flex-col gap-1.5 touch-none select-none">
              {/* Top Row: DRIFT | NITRO */}
              <div className="flex items-center gap-1.5 justify-end">
                <button
                  type="button"
                  onPointerDown={() => onTouchChange({ drift: true })}
                  onPointerUp={() => onTouchChange({ drift: false })}
                  onPointerLeave={() => onTouchChange({ drift: false })}
                  onPointerCancel={() => onTouchChange({ drift: false })}
                  className="h-11 px-3 sm:px-3.5 rounded-lg bg-[#0B0E14]/90 border border-white/20 text-[11px] sm:text-xs font-display font-bold text-slate-200 active:bg-sky-400 active:text-slate-950 touch-none select-none shadow-lg"
                >
                  DRIFT
                </button>
                <button
                  type="button"
                  onPointerDown={() => onTouchChange({ nitro: true })}
                  onPointerUp={() => onTouchChange({ nitro: false })}
                  onPointerLeave={() => onTouchChange({ nitro: false })}
                  onPointerCancel={() => onTouchChange({ nitro: false })}
                  className="h-11 px-3 sm:px-3.5 rounded-lg bg-[#0B0E14]/90 border border-sky-400/60 text-[11px] sm:text-xs font-display font-bold text-sky-300 active:bg-sky-400 active:text-slate-950 touch-none select-none shadow-lg"
                >
                  NITRO
                </button>
              </div>

              {/* Bottom Row: BRK | GAS */}
              <div className="flex items-center gap-1.5 justify-end">
                <button
                  type="button"
                  onPointerDown={() => onTouchChange({ brake: true })}
                  onPointerUp={() => onTouchChange({ brake: false })}
                  onPointerLeave={() => onTouchChange({ brake: false })}
                  onPointerCancel={() => onTouchChange({ brake: false })}
                  className="h-12 px-3.5 sm:px-4 rounded-lg bg-red-950/90 border border-red-400/50 text-xs font-display font-bold text-red-200 active:bg-red-500 active:text-white touch-none select-none shadow-lg"
                >
                  BRK
                </button>
                <button
                  type="button"
                  onPointerDown={() => onTouchChange({ throttle: true })}
                  onPointerUp={() => onTouchChange({ throttle: false })}
                  onPointerLeave={() => onTouchChange({ throttle: false })}
                  onPointerCancel={() => onTouchChange({ throttle: false })}
                  className="h-12 px-4.5 sm:px-5 rounded-lg bg-amber-500/95 border border-amber-300/70 text-xs font-display font-bold text-slate-950 active:bg-amber-400 touch-none select-none shadow-lg"
                >
                  GAS
                </button>
              </div>
            </div>
          )}

          {/* Custom Simulator Speedometer + RPM + Nitro + Drift Gauge (Desktop) */}
          {!showMobileControls && <RacingSpeedometer hud={hud} variant="cluster" />}
        </div>
      </div>
    </div>
  );
};
