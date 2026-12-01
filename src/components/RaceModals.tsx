import React from 'react';
import { RotateCcw, Play, Trophy, Home, Sun, Sunset, Moon, CloudRain } from 'lucide-react';
import { AtmosphereConfig, GameMode, HudTelemetry, TimeOfDay } from '../game/types';
import { formatRaceTime } from './RaceHud';
import { KaifLogo } from './KaifBrand';

interface PauseModalProps {
  mode: GameMode;
  atmosphere: AtmosphereConfig;
  onSetAtmosphere: (partial: Partial<AtmosphereConfig>) => void;
  onResume: () => void;
  onRestart: () => void;
  onExitToTitle: () => void;
}

const PAUSE_TIME_OPTIONS: Array<{ id: TimeOfDay; label: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'daylight', label: 'Day', Icon: Sun },
  { id: 'sunset', label: 'Sunset', Icon: Sunset },
  { id: 'night', label: 'Night', Icon: Moon },
];

export const PauseModal: React.FC<PauseModalProps> = ({
  mode,
  atmosphere,
  onSetAtmosphere,
  onResume,
  onRestart,
  onExitToTitle,
}) => {
  const isFreeDrive = mode === 'freedrive';

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#0B0E14]/75">
      <div className="w-full max-w-sm rounded-xl bg-[#111622] border border-white/15 p-6 space-y-5">
        <div>
          <h2 className="font-display font-bold text-2xl text-white">
            {isFreeDrive ? 'Free Drive Paused' : 'Race Paused'}
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Press Esc to resume driving at any time.
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-medium tracking-wider text-slate-400 uppercase">
            Atmosphere &amp; Weather
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {PAUSE_TIME_OPTIONS.map(({ id, label, Icon }) => {
              const active = atmosphere.timeOfDay === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSetAtmosphere({ timeOfDay: id })}
                  className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    active
                      ? 'bg-slate-800 border-amber-400/80 text-white'
                      : 'bg-[#0B0E14]/70 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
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
              className={`flex items-center justify-center gap-1 px-2 py-2 rounded-lg border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                atmosphere.rain
                  ? 'bg-[#102033] border-sky-400/80 text-sky-100'
                  : 'bg-[#0B0E14]/70 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <CloudRain className={`w-3.5 h-3.5 shrink-0 ${atmosphere.rain ? 'text-sky-400' : 'text-slate-400'}`} />
              <span>Rain</span>
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Play className="w-4 h-4 fill-current" />
            {isFreeDrive ? 'Resume Driving' : 'Resume Race'}
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <RotateCcw className="w-4 h-4" />
            {isFreeDrive ? 'Reset Position' : 'Restart Race'}
          </button>
          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-transparent border border-white/15 hover:bg-white/5 text-slate-200 font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Home className="w-4 h-4" />
            {isFreeDrive ? 'Return to Main Menu' : 'Garage & Car Select'}
          </button>
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <KaifLogo size="sm" showStudioSubtitle={false} />
          <span className="font-display tracking-wider text-slate-300">KAIF GAMES</span>
        </div>
      </div>
    </div>
  );
};

interface FinishModalProps {
  hud: HudTelemetry;
  onRestart: () => void;
  onExitToTitle: () => void;
}

export const FinishModal: React.FC<FinishModalProps> = ({
  hud,
  onRestart,
  onExitToTitle,
}) => {
  const playerRank = hud.standings.find((s) => s.isPlayer)?.position ?? hud.position;
  const podiumHeading =
    playerRank === 1
      ? 'Victory — 1st Place'
      : playerRank === 2
        ? 'Podium — 2nd Place'
        : playerRank === 3
          ? 'Podium — 3rd Place'
          : 'Race Complete — 4th Place';

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#0B0E14]/80">
      <div className="w-full max-w-xl rounded-xl bg-[#111622] border border-white/15 p-6 sm:p-7 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-amber-400 font-medium">
              Checkered Flag · {hud.totalLaps} Laps
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mt-1">
              {podiumHeading}
            </h2>
          </div>
          <div className="w-11 h-11 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
        </div>

        {/* Standings Table */}
        <div className="overflow-hidden rounded-lg border border-white/10 bg-[#0B0E14]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 px-3">Pos</th>
                <th className="py-2.5 px-3">Driver</th>
                <th className="py-2.5 px-3">Car</th>
                <th className="py-2.5 px-3 text-right">Best Lap</th>
                <th className="py-2.5 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {hud.standings.map((row) => (
                <tr
                  key={row.id}
                  className={`border-b last:border-b-0 border-white/5 ${
                    row.isPlayer ? 'bg-amber-500/10 text-white font-semibold' : 'text-slate-300'
                  }`}
                >
                  <td className="py-2.5 px-3 font-display font-bold tabular-nums">
                    {row.position}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span>{row.name}</span>
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-400">{row.carName}</td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular text-sky-400">
                    {formatRaceTime(row.bestLapMs)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular">
                    {row.finished ? formatRaceTime(row.totalTimeMs) : 'Racing'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            onClick={onRestart}
            className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <RotateCcw className="w-4 h-4" />
            Race Again
          </button>
          <button
            type="button"
            onClick={onExitToTitle}
            className="flex-1 flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Home className="w-4 h-4" />
            Change Car
          </button>
        </div>

        <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
          <KaifLogo size="sm" showStudioSubtitle />
          <span className="font-medium text-slate-300">
            Created by <span className="font-display font-bold text-amber-400">KAIF</span>
          </span>
        </div>
      </div>
    </div>
  );
};
