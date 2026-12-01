import React from 'react';

interface KaifLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showStudioSubtitle?: boolean;
  className?: string;
}

/**
 * Bespoke geometric "KAIF" emblem + wordmark for KAIF GAMES.
 */
export const KaifLogo: React.FC<KaifLogoProps> = ({
  size = 'md',
  showStudioSubtitle = true,
  className = '',
}) => {
  const iconSize = size === 'lg' ? 'w-12 h-12' : size === 'sm' ? 'w-6 h-6' : 'w-9 h-9';
  const titleClass =
    size === 'lg'
      ? 'text-3xl tracking-[0.22em]'
      : size === 'sm'
        ? 'text-sm tracking-[0.18em]'
        : 'text-xl tracking-[0.2em]';
  const subClass = size === 'lg' ? 'text-xs tracking-[0.34em]' : 'text-[10px] tracking-[0.28em]';

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Stylized Geometric K Emblem */}
      <div
        className={`relative overflow-hidden rounded-lg bg-[#121824] border border-amber-400/35 flex items-center justify-center shrink-0 ${iconSize}`}
      >
        <svg viewBox="0 0 40 40" className="w-[74%] h-[74%]" aria-hidden="true">
          <defs>
            <linearGradient id="kaifBladeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#EF4444" />
            </linearGradient>
          </defs>
          {/* Left vertical carbon pillar */}
          <polygon points="7,6 14,6 14,34 7,34" fill="#F8FAFC" />
          {/* Upper racing chevron */}
          <polygon points="15,20 27,6 34,6 21,21" fill="url(#kaifBladeGrad)" />
          {/* Lower racing chevron */}
          <polygon points="15,20 21,19 34,34 27,34" fill="url(#kaifBladeGrad)" />
        </svg>
        <span
          aria-hidden="true"
          className="kaif-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
      </div>

      <div className="leading-none">
        <div className={`font-display font-bold text-white ${titleClass}`}>
          KAIF
        </div>
        {showStudioSubtitle && (
          <div className={`font-display font-semibold text-amber-400 mt-1 ${subClass}`}>
            KAIF GAMES
          </div>
        )}
      </div>
    </div>
  );
};
