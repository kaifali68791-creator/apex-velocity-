import React from 'react';
import { ArrowLeft, Check, Compass, MapPin, Play } from 'lucide-react';
import { MAP_PRESETS, MapId } from '../game/types';
import { KaifLogo } from './KaifBrand';

interface MapSelectModalProps {
  selectedMapId: MapId;
  onSelectMap: (mapId: MapId) => void;
  onStartRace: (mapId: MapId) => void;
  onStartFreeDrive: (mapId: MapId) => void;
  onClose: () => void;
}

export const MapSelectModal: React.FC<MapSelectModalProps> = ({
  selectedMapId,
  onSelectMap,
  onStartRace,
  onStartFreeDrive,
  onClose,
}) => {
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#0B0E14]/95 overflow-y-auto p-4 sm:p-6 md:p-8">
      <div className="max-w-6xl w-full mx-auto flex-1 flex flex-col justify-between gap-6">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#141A26] border border-white/15 hover:border-amber-400/70 text-sm font-medium text-slate-200 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
            <div>
              <div className="text-[11px] uppercase tracking-[0.2em] text-amber-400 font-semibold">
                Circuit &amp; Open Route Selection
              </div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-white leading-tight">
                Select Map
              </h1>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-3">
            <KaifLogo size="sm" showStudioSubtitle={false} />
            <span className="text-xs text-slate-400">All maps unlocked in Race &amp; Free Drive</span>
          </div>
        </div>

        {/* 3-Card Map Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 my-auto">
          {MAP_PRESETS.map((map) => {
            const isSelected = map.id === selectedMapId;
            return (
              <div
                key={map.id}
                className={`group flex flex-col rounded-xl border overflow-hidden transition-colors ${
                  isSelected
                    ? 'bg-[#141C2B] border-amber-400'
                    : 'bg-[#111622] border-white/12 hover:border-white/30'
                }`}
              >
                {/* Clickable Preview Image */}
                <button
                  type="button"
                  onClick={() => onSelectMap(map.id)}
                  className="relative aspect-video w-full overflow-hidden bg-slate-900 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <img
                    src={map.previewUrl}
                    alt={`${map.name} preview`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/20 to-transparent" />

                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded bg-[#0B0E14]/85 border border-white/15 text-[10px] font-display font-bold tracking-wider text-amber-300">
                      {map.badge}
                    </span>
                  </div>

                  {isSelected && (
                    <div className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-slate-950 text-[11px] font-display font-bold">
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      SELECTED
                    </div>
                  )}

                  <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-xl text-white leading-tight">
                        {map.name}
                      </h2>
                      <p className="text-xs text-slate-300 mt-0.5">{map.subtitle}</p>
                    </div>
                  </div>
                </button>

                {/* Metadata & Quick Actions */}
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs border-b border-white/10 pb-2.5">
                      <span className="inline-flex items-center gap-1.5 text-slate-300 font-mono-tabular">
                        <MapPin className="w-3.5 h-3.5 text-amber-400" />
                        Length: <strong className="text-white">{map.lengthLabel}</strong>
                      </span>
                      <span className="text-slate-400">
                        Spec: <strong className="text-slate-200">{map.difficulty}</strong>
                      </span>
                    </div>

                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {map.highlights.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectMap(map.id);
                        onClose();
                      }}
                      className={`w-full py-2.5 px-4 rounded-lg font-display font-bold text-sm tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        isSelected
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-white border border-white/10'
                      }`}
                    >
                      {isSelected ? 'Use Selected Map' : 'Select Map'}
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onStartRace(map.id)}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0B0E14] hover:bg-amber-500/15 border border-amber-400/40 text-xs font-display font-semibold text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Race
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartFreeDrive(map.id)}
                        className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0B0E14] hover:bg-emerald-500/15 border border-emerald-400/40 text-xs font-display font-semibold text-emerald-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Free Drive
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Attribution */}
        <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>Select any map to preview it live in 3D or launch straight into Race or Free Drive.</span>
          <span className="font-display tracking-widest text-amber-400">KAIF GAMES</span>
        </div>
      </div>
    </div>
  );
};
