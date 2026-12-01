import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { HudTelemetry } from '../game/types';

interface RacingSpeedometerProps {
  hud: HudTelemetry;
  variant: 'cluster' | 'compact';
}

const MAX_SPEED_KMH = 360;
const START_ANGLE_DEG = 135;
const SWEEP_ANGLE_DEG = 270;

const MAJOR_TICKS = [0, 40, 80, 120, 160, 200, 240, 280, 320, 360];
const ALL_TICKS = Array.from({ length: 37 }, (_, i) => i * 10);

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const span = endDeg - startDeg;
  if (span <= 0.15) return '';
  const safeSpan = Math.min(span, 359.5);
  const start = polarToCartesian(cx, cy, r, startDeg);
  const end = polarToCartesian(cx, cy, r, startDeg + safeSpan);
  const largeArcFlag = safeSpan > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

interface SmoothedValues {
  speed: number;
  displaySpeed: number;
  rpm: number;
}

function useSmoothedTelemetry(targetSpeed: number, targetRpm: number): SmoothedValues {
  const targetRef = useRef({ speed: targetSpeed, rpm: targetRpm });
  targetRef.current.speed = targetSpeed;
  targetRef.current.rpm = targetRpm;

  const stateRef = useRef<SmoothedValues>({
    speed: targetSpeed,
    displaySpeed: Math.round(targetSpeed),
    rpm: targetRpm,
  });

  const [values, setValues] = useState<SmoothedValues>(() => ({
    speed: targetSpeed,
    displaySpeed: Math.round(targetSpeed),
    rpm: targetRpm,
  }));

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const snapped = {
        speed: targetSpeed,
        displaySpeed: Math.round(targetSpeed),
        rpm: targetRpm,
      };
      stateRef.current = snapped;
      setValues(snapped);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) * 0.001));
      lastTs = now;

      const tSpeed = targetRef.current.speed;
      const tRpm = targetRef.current.rpm;
      const cur = stateRef.current;

      const speedBlend = 1 - Math.exp(-20 * dt);
      const rpmBlend = 1 - Math.exp(-22 * dt);

      let nextSpeed = cur.speed + (tSpeed - cur.speed) * speedBlend;
      let nextRpm = cur.rpm + (tRpm - cur.rpm) * rpmBlend;

      if (Math.abs(tSpeed - nextSpeed) < 0.04) nextSpeed = tSpeed;
      if (Math.abs(tRpm - nextRpm) < 0.002) nextRpm = tRpm;

      // Deadband hysteresis prevents steady-cruise 1 km/h digit flicker while staying exact
      let nextDisplay = cur.displaySpeed;
      if (tSpeed === 0 && nextSpeed < 0.5) {
        nextDisplay = 0;
      } else {
        const rounded = Math.round(nextSpeed);
        if (rounded !== cur.displaySpeed) {
          if (Math.abs(nextSpeed - cur.displaySpeed) >= 0.62 || Math.abs(tSpeed - cur.displaySpeed) >= 1.0) {
            nextDisplay = rounded;
          }
        }
      }

      const speedMoved = Math.abs(nextSpeed - cur.speed) > 0.03;
      const rpmMoved = Math.abs(nextRpm - cur.rpm) > 0.002;
      const digitChanged = nextDisplay !== cur.displaySpeed;

      if (speedMoved || rpmMoved || digitChanged) {
        const updated = {
          speed: nextSpeed,
          displaySpeed: nextDisplay,
          rpm: nextRpm,
        };
        stateRef.current = updated;
        setValues(updated);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return values;
}

export const RacingSpeedometer: React.FC<RacingSpeedometerProps> = ({ hud, variant }) => {
  const uid = useId().replace(/:/g, '');
  const smooth = useSmoothedTelemetry(hud.speedKmh, hud.rpm);

  const speedFrac = clamp(smooth.speed / MAX_SPEED_KMH, 0, 1);
  const rpmFrac = clamp(smooth.rpm, 0, 1);
  const needleAngle = START_ANGLE_DEG + speedFrac * SWEEP_ANGLE_DEG;
  const isRedline = rpmFrac >= 0.85;
  const isBoost = hud.boostActive;

  const accentStroke = isBoost ? '#38BDF8' : isRedline ? '#EF4444' : '#F59E0B';
  const gearTone = isBoost
    ? 'border-sky-400/55 bg-sky-500/12 text-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.22)]'
    : isRedline
      ? 'border-red-500/65 bg-red-500/15 text-red-300 shadow-[0_0_12px_rgba(239,68,68,0.25)]'
      : 'border-amber-400/50 bg-amber-500/12 text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.16)]';

  const clusterGeometry = useMemo(() => {
    const cx = 80;
    const cy = 78;
    const tickElements = ALL_TICKS.map((val) => {
      const frac = val / MAX_SPEED_KMH;
      const angle = START_ANGLE_DEG + frac * SWEEP_ANGLE_DEG;
      const isMajor = val % 40 === 0;
      const isMid = !isMajor && val % 20 === 0;
      const rOuter = 60.5;
      const rInner = isMajor ? 53.5 : isMid ? 55.8 : 57.6;
      const p1 = polarToCartesian(cx, cy, rInner, angle);
      const p2 = polarToCartesian(cx, cy, rOuter, angle);
      const labelPt = isMajor ? polarToCartesian(cx, cy, 45.8, angle) : null;
      return { val, isMajor, isMid, p1, p2, labelPt };
    });
    const bgSpeedArc = describeArc(cx, cy, 65.5, START_ANGLE_DEG, START_ANGLE_DEG + SWEEP_ANGLE_DEG);
    const bgRpmArc = describeArc(cx, cy, 37.5, START_ANGLE_DEG, START_ANGLE_DEG + SWEEP_ANGLE_DEG);
    return { cx, cy, tickElements, bgSpeedArc, bgRpmArc };
  }, []);

  if (variant === 'compact') {
    const mCx = 27;
    const mCy = 27;
    const mRadius = 21.5;
    const mBgArc = describeArc(mCx, mCy, mRadius, START_ANGLE_DEG, START_ANGLE_DEG + SWEEP_ANGLE_DEG);
    const mSpeedArc = describeArc(
      mCx,
      mCy,
      mRadius,
      START_ANGLE_DEG,
      START_ANGLE_DEG + Math.max(0.015, speedFrac) * SWEEP_ANGLE_DEG,
    );
    const mRpmArc = describeArc(
      mCx,
      mCy,
      16.2,
      START_ANGLE_DEG,
      START_ANGLE_DEG + Math.max(0.04, rpmFrac) * SWEEP_ANGLE_DEG,
    );

    return (
      <div className="relative z-10 flex items-center justify-between gap-2.5 bg-[#090D14]/92 backdrop-blur-md border border-white/15 rounded-lg px-2.5 py-1.5 w-full shadow-[0_6px_20px_rgba(0,0,0,0.45)]">
        {/* Mini Circular Digital Gauge + Speed + Prominent Gear */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 54 54" className="w-full h-full overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id={`mSpeedGrad-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor={isBoost ? '#38BDF8' : '#E2E8F0'} />
                  <stop offset="60%" stopColor={isBoost ? '#0EA5E9' : '#F59E0B'} />
                  <stop offset="100%" stopColor={isBoost ? '#7DD3FC' : '#EF4444'} />
                </linearGradient>
              </defs>
              <circle cx={mCx} cy={mCy} r={24.5} fill="#05070B" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
              <path d={mBgArc} fill="none" stroke="#1E293B" strokeWidth="3.6" strokeLinecap="round" />
              {mSpeedArc && (
                <path
                  d={mSpeedArc}
                  fill="none"
                  stroke={`url(#mSpeedGrad-${uid})`}
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
              )}
              {mRpmArc && (
                <path
                  d={mRpmArc}
                  fill="none"
                  stroke={accentStroke}
                  strokeOpacity="0.6"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              )}
              {/* Compact Needle */}
              <g transform={`rotate(${needleAngle.toFixed(2)} ${mCx} ${mCy})`}>
                <line
                  x1={mCx + 7}
                  y1={mCy}
                  x2={mCx + 22.5}
                  y2={mCy}
                  stroke={isBoost ? '#7DD3FC' : '#FB923C'}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx={mCx} cy={mCy} r="3.2" fill="#0F172A" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              </g>
            </svg>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex flex-col leading-none">
              <span className="font-display font-bold text-[24px] text-white tabular-nums tracking-tight leading-none drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
                {smooth.displaySpeed}
              </span>
              <span className="text-[8.5px] font-semibold tracking-[0.2em] text-slate-400 mt-0.5">
                KM/H
              </span>
            </div>

            <div
              className={`min-w-[32px] px-1.5 py-1 rounded border text-center font-display font-bold text-sm leading-none tabular-nums transition-colors duration-150 ${gearTone}`}
              aria-label={`Gear ${hud.gear}`}
            >
              G{hud.gear}
            </div>
          </div>
        </div>

        {/* Compact N2O & DRF telemetry bars */}
        <div className="flex items-center gap-2 flex-1 max-w-[132px] pl-1 border-l border-white/10">
          <div className="flex-1 min-w-0">
            <div className="flex justify-between text-[8px] font-semibold tracking-wider text-slate-400 mb-0.5">
              <span className={hud.boostActive ? 'text-sky-300' : ''}>N2O</span>
              <span className="font-mono-tabular text-slate-200">{hud.nitro}%</span>
            </div>
            <div className="h-1.5 rounded-sm bg-slate-800/90 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-transform duration-100 origin-left"
                style={{ transform: `scaleX(${hud.nitro / 100})` }}
              />
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex justify-between text-[8px] font-semibold tracking-wider text-slate-400 mb-0.5">
              <span className={hud.isDrifting ? 'text-amber-300' : ''}>DRF</span>
              <span className="font-mono-tabular text-slate-200">{hud.driftCharge}%</span>
            </div>
            <div className="h-1.5 rounded-sm bg-slate-800/90 overflow-hidden">
              <div
                className={`h-full transition-transform duration-100 origin-left ${
                  hud.driftCharge >= 35 ? 'bg-amber-400' : 'bg-slate-400'
                }`}
                style={{ transform: `scaleX(${hud.driftCharge / 100})` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Desktop Simulator Instrument Cluster
  const { cx, cy, tickElements, bgSpeedArc, bgRpmArc } = clusterGeometry;
  const activeSpeedArc = describeArc(
    cx,
    cy,
    65.5,
    START_ANGLE_DEG,
    START_ANGLE_DEG + Math.max(0.01, speedFrac) * SWEEP_ANGLE_DEG,
  );
  const activeRpmArc = describeArc(
    cx,
    cy,
    37.5,
    START_ANGLE_DEG,
    START_ANGLE_DEG + Math.max(0.03, rpmFrac) * SWEEP_ANGLE_DEG,
  );

  return (
    <div className="flex items-center gap-3.5 bg-[#090D14]/92 backdrop-blur-md border border-white/14 rounded-xl px-4 py-2.5 shadow-[0_14px_36px_rgba(0,0,0,0.58)]">
      {/* Main Analog-Digital Speedometer Dial */}
      <div className="relative w-[152px] h-[140px] shrink-0 select-none">
        <svg viewBox="0 0 160 148" className="w-full h-full overflow-visible" aria-hidden="true">
          <defs>
            <radialGradient id={`dialFace-${uid}`} cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#131A26" />
              <stop offset="68%" stopColor="#0A0E16" />
              <stop offset="100%" stopColor="#05070B" />
            </radialGradient>
            <linearGradient id={`speedArc-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor={isBoost ? '#38BDF8' : '#E2E8F0'} />
              <stop offset="55%" stopColor={isBoost ? '#0EA5E9' : '#F59E0B'} />
              <stop offset="100%" stopColor={isBoost ? '#7DD3FC' : '#EF4444'} />
            </linearGradient>
            <filter id={`glowSoft-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer Bezel Housing & Subtle Rim Lighting */}
          <circle
            cx={cx}
            cy={cy}
            r="72.5"
            fill={`url(#dialFace-${uid})`}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1.25"
          />
          <circle cx={cx} cy={cy} r="69.5" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.75" />

          {/* Speed Track + Illuminated Progress Arc */}
          <path d={bgSpeedArc} fill="none" stroke="#161F2E" strokeWidth="5.2" strokeLinecap="round" />
          {activeSpeedArc && (
            <path
              d={activeSpeedArc}
              fill="none"
              stroke={`url(#speedArc-${uid})`}
              strokeWidth="5.2"
              strokeLinecap="round"
              filter={`url(#glowSoft-${uid})`}
            />
          )}

          {/* Tick Marks & Speed Numerals (0..360) */}
          {tickElements.map(({ val, isMajor, isMid, p1, p2, labelPt }) => {
            const lit = smooth.speed >= val - 2;
            const highZone = val >= 280;
            const strokeColor = lit
              ? isBoost
                ? '#7DD3FC'
                : highZone
                  ? '#F87171'
                  : '#F8FAFC'
              : highZone
                ? 'rgba(239, 68, 68, 0.36)'
                : isMajor
                  ? 'rgba(148, 163, 184, 0.55)'
                  : 'rgba(100, 116, 139, 0.32)';

            return (
              <g key={val}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={strokeColor}
                  strokeWidth={isMajor ? 1.8 : isMid ? 1.15 : 0.75}
                  strokeLinecap="round"
                />
                {labelPt && MAJOR_TICKS.includes(val) && (
                  <text
                    x={labelPt.x}
                    y={labelPt.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={lit ? '#E2E8F0' : 'rgba(148, 163, 184, 0.6)'}
                    fontSize="6.6"
                    fontWeight={lit ? '700' : '600'}
                    className="font-mono-tabular"
                  >
                    {val}
                  </text>
                )}
              </g>
            );
          })}

          {/* Inner RPM Tachometer Ring */}
          <path d={bgRpmArc} fill="none" stroke="#182233" strokeWidth="2.6" strokeLinecap="round" />
          {activeRpmArc && (
            <path
              d={activeRpmArc}
              fill="none"
              stroke={accentStroke}
              strokeOpacity="0.88"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          )}

          {/* Subtle Inner Hub Border */}
          <circle cx={cx} cy={cy} r="33.5" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="0.9" />

          {/* Tapered Racing Speed Needle (sweeps perimeter cleanly outside center hub) */}
          <g transform={`rotate(${needleAngle.toFixed(2)} ${cx} ${cy})`} filter={`url(#glowSoft-${uid})`}>
            <polygon
              points={`${cx + 31},${cy - 2.0} ${cx + 62.5},${cy - 0.55} ${cx + 62.5},${cy + 0.55} ${cx + 31},${cy + 2.0}`}
              fill={isBoost ? '#38BDF8' : '#FB923C'}
            />
            <line
              x1={cx + 33}
              y1={cy}
              x2={cx + 61.5}
              y2={cy}
              stroke="#FFFFFF"
              strokeOpacity="0.78"
              strokeWidth="0.7"
              strokeLinecap="round"
            />
          </g>
        </svg>

        {/* Center High-Contrast Speed Readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pb-2 pointer-events-none">
          <span
            className="font-display font-bold text-[36px] leading-none text-white tabular-nums tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]"
            aria-label={`${smooth.displaySpeed} kilometers per hour`}
          >
            {smooth.displaySpeed}
          </span>
          <span className="text-[9.5px] font-semibold tracking-[0.24em] text-slate-400 mt-1">
            KM/H
          </span>
        </div>

        {/* Prominent Gear Plate seated in lower dial cutout */}
        <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 pointer-events-none">
          <div
            className={`px-3 py-0.5 rounded-md border font-display font-bold text-base leading-tight tabular-nums tracking-wider transition-colors duration-150 ${gearTone}`}
            aria-label={`Gear ${hud.gear}`}
          >
            G{hud.gear}
          </div>
        </div>
      </div>

      {/* Side Telemetry Stack: Nitro + Drift + RPM Strip */}
      <div className="w-[104px] space-y-2.5 pl-3 border-l border-white/10">
        <div>
          <div className="flex items-center justify-between text-[10px] tracking-wider mb-1">
            <span className={isRedline ? 'text-red-400 font-semibold' : 'text-slate-400 font-medium'}>
              RPM
            </span>
            <span className="font-mono-tabular text-slate-200">{Math.round(rpmFrac * 100)}%</span>
          </div>
          <div className="h-1.5 rounded-sm bg-slate-800/95 overflow-hidden">
            <div
              className="h-full transition-colors duration-150 origin-left"
              style={{
                backgroundColor: accentStroke,
                transform: `scaleX(${rpmFrac})`,
              }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[10px] tracking-wider mb-1">
            <span className={hud.boostActive ? 'text-sky-300 font-semibold' : 'text-slate-400 font-medium'}>
              NITRO
            </span>
            <span className="font-mono-tabular text-slate-200">{hud.nitro}%</span>
          </div>
          <div className="h-2 rounded-sm bg-slate-800/95 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-transform duration-100 origin-left"
              style={{ transform: `scaleX(${hud.nitro / 100})` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[10px] tracking-wider mb-1">
            <span className={hud.isDrifting ? 'text-amber-300 font-semibold' : 'text-slate-400 font-medium'}>
              DRIFT
            </span>
            <span className="font-mono-tabular text-slate-200">{hud.driftCharge}%</span>
          </div>
          <div className="h-2 rounded-sm bg-slate-800/95 overflow-hidden">
            <div
              className={`h-full transition-transform duration-100 origin-left ${
                hud.driftCharge >= 35 ? 'bg-amber-400' : 'bg-slate-400'
              }`}
              style={{ transform: `scaleX(${hud.driftCharge / 100})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
