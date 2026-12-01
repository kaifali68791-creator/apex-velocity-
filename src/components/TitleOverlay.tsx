import React from 'react';
import { Volume2, VolumeX, Play, Compass, Sun, Sunset, Moon, CloudRain, MapPin, ChevronRight } from 'lucide-react';
import { AtmosphereConfig, CAR_PRESETS, CarPreset, MapPreset, TimeOfDay } from '../game/types';
import { KaifLogo } from './KaifBrand';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  selectedPreset: CarPreset;
  onSelectPreset: (preset: CarPreset) => void;
  selectedMap: MapPreset;
  onOpenMapSelect: () => void;
  atmosphere: AtmosphereConfig;
  onSetAtmosphere: (partial: Partial<AtmosphereConfig>) => void;
  onStartRace: () => void;
  onStartFreeDrive: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const TIME_OPTIONS: Array<{ id: TimeOfDay; label: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'daylight', label: 'Daylight', Icon: Sun },
  { id: 'sunset', label: 'Sunset', Icon: Sunset },
  { id: 'night', label: 'Night', Icon: Moon },
];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  selectedPreset,
  onSelectPreset,
  selectedMap,
  onOpenMapSelect,
  atmosphere,
  onSetAtmosphere,
  onStartRace,
  onStartFreeDrive,
  muted,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-6 md:p-10 overflow-y-auto bg-gradient-to-r from-[#0B0E14]/90 via-[#0B0E14]/45 to-transparent">
      {/* Top Row: KAIF Studio Mark + Bespoke SVG Title Lockup & Audio Toggle */}
      <div className="flex items-start justify-between">
        <div className="pointer-events-auto max-w-lg kaif-enter">
          <div className="mb-3">
            <KaifLogo size="md" showStudioSubtitle />
          </div>
          {/* Bespoke Inline SVG Title Lockup */}
          <svg
            viewBox="0 0 460 108"
            className="w-72 sm:w-96 h-auto"
            role="img"
            aria-label="Apex Velocity"
          >
            <defs>
              <linearGradient id="apexAccent" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#EF4444" />
              </linearGradient>
            </defs>
            {/* Geometric Wing Emblem */}
            <polygon points="4,46 38,18 68,18 34,46" fill="url(#apexAccent)" />
            <polygon points="18,58 48,34 78,34 48,58" fill="#F8FAFC" fillOpacity="0.9" />
            <rect x="4" y="68" width="66" height="4" fill="#F59E0B" />

            {/* Display Title */}
            <text
              x="90"
              y="44"
              fill="#F8FAFC"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontSize="40"
              letterSpacing="2"
            >
              APEX
            </text>
            <text
              x="90"
              y="84"
              fill="url(#apexAccent)"
              fontFamily="'Chakra Petch', sans-serif"
              fontWeight="700"
              fontSize="36"
              letterSpacing="4"
            >
              VELOCITY
            </text>
          </svg>
          <p className="mt-2 text-sm sm:text-base text-slate-300 max-w-md leading-relaxed">
            Three-lap alpine GT circuit championship. Chain power-slide drifts to charge nitro and overtake three rival GT drivers.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto h-11 w-11 flex items-center justify-center rounded-lg bg-[#0B0E14]/85 border border-white/15 text-slate-200 hover:text-white hover:border-amber-400/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Middle-Left: Active Map Selector + Car Selection + Start CTA */}
      <div className="pointer-events-auto max-w-md space-y-3 sm:space-y-4 my-4 sm:my-auto">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium tracking-wider text-slate-400 uppercase">
            <span>Circuit / Map</span>
            <span className="text-amber-400 font-mono-tabular">3 Maps</span>
          </div>
          <button
            type="button"
            onClick={onOpenMapSelect}
            className="w-full flex items-center gap-3 p-2.5 rounded-lg bg-[#0B0E14]/88 hover:bg-[#141A26]/95 border border-white/15 hover:border-amber-400/80 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <img
              src={selectedMap.previewUrl}
              alt={selectedMap.name}
              referrerPolicy="no-referrer"
              className="w-20 h-12 rounded object-cover shrink-0 border border-white/15"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-amber-400 uppercase">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{selectedMap.badge}</span>
              </div>
              <div className="font-display font-bold text-base text-white leading-tight truncate">
                {selectedMap.name}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {selectedMap.lengthLabel} · {selectedMap.subtitle}
              </div>
            </div>
            <div className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded bg-amber-500/15 border border-amber-400/40 text-xs font-display font-bold text-amber-300 shrink-0">
              <span>Select</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </div>
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium tracking-wider text-slate-400 uppercase">
            Select Machine
          </div>
          <div className="grid grid-cols-1 gap-2">
            {CAR_PRESETS.map((preset) => {
              const active = preset.id === selectedPreset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={`text-left px-4 py-3 rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    active
                      ? 'bg-[#141A26]/95 border-amber-400/80 text-white'
                      : 'bg-[#0B0E14]/80 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0 border border-white/20"
                        style={{ backgroundColor: preset.hexPrimary }}
                      />
                      <div className="truncate">
                        <div className="font-display font-bold text-base leading-tight">
                          {preset.name}
                        </div>
                        <div className="text-xs text-slate-400 truncate">{preset.subtitle}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-[11px] font-mono-tabular text-slate-300">
                      <span>SPD {preset.statSpeed}</span>
                      <span className="text-slate-600">/</span>
                      <span>HDL {preset.statHandling}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Car Stat Strip */}
        <div className="grid grid-cols-3 gap-3 px-4 py-3 rounded-lg bg-[#0B0E14]/85 border border-white/10">
          <div>
            <div className="text-[11px] text-slate-400 mb-1">Top Speed</div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${selectedPreset.statSpeed / 100})` }}
              />
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 mb-1">Handling</div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${selectedPreset.statHandling / 100})` }}
              />
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400 mb-1">Nitro Yield</div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-red-500 transition-transform duration-200 origin-left"
                style={{ transform: `scaleX(${selectedPreset.statNitro / 100})` }}
              />
            </div>
          </div>
        </div>

        {/* Compact Time-of-Day & Rain Atmosphere Bar */}
        <div className="space-y-2">
          <div className="text-xs font-medium tracking-wider text-slate-400 uppercase">
            Atmosphere &amp; Weather
          </div>
          <div className="grid grid-cols-4 gap-2">
            {TIME_OPTIONS.map(({ id, label, Icon }) => {
              const active = atmosphere.timeOfDay === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSetAtmosphere({ timeOfDay: id })}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    active
                      ? 'bg-[#141A26]/95 border-amber-400/80 text-white'
                      : 'bg-[#0B0E14]/80 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                  <span>{label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onSetAtmosphere({ rain: !atmosphere.rain })}
              aria-pressed={atmosphere.rain}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                atmosphere.rain
                  ? 'bg-[#102033]/95 border-sky-400/80 text-sky-100'
                  : 'bg-[#0B0E14]/80 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <CloudRain className={`w-3.5 h-3.5 shrink-0 ${atmosphere.rain ? 'text-sky-400' : 'text-slate-400'}`} />
              <span>Rain</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            onClick={onStartRace}
            className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 font-display font-bold text-lg tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            Start Race
          </button>

          <button
            type="button"
            onClick={onStartFreeDrive}
            className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 active:bg-emerald-500/35 border border-emerald-400/65 text-emerald-100 font-display font-bold text-lg tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 whitespace-nowrap"
          >
            <Compass className="w-5 h-5 text-emerald-400" />
            Free Drive
          </button>
        </div>
      </div>

      {/* Bottom: Single Flat Control-Hint Line + Studio Attribution */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-slate-300/90 font-medium tracking-wide">
          WASD / Arrows Drive · Space Drift · Shift Nitro · C Camera · Esc Pause
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300/80 bg-[#0B0E14]/75 border border-white/10 rounded-md px-3 py-1.5">
          <span className="font-display font-semibold tracking-widest text-amber-400">KAIF GAMES</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>Created by KAIF</span>
        </div>
      </div>
    </div>
  );
};
