import React, { useId } from 'react';

interface ViaIALogoProps {
  size?: number;
  showWordmark?: boolean;
  animated?: boolean;
}

/**
 * Marca e ícone vetorial exclusivo da ViaIA:
 * Monograma "V" em asa aerodinâmica ascendente + centelha de Inteligência Artificial.
 */
export const ViaIALogo: React.FC<ViaIALogoProps> = ({
  size = 28,
  showWordmark = false,
  animated = false,
}) => {
  const uid = useId().replace(/:/g, '');

  return (
    <span className="viaia-brand-mark">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={animated ? 'viaia-mark-svg is-animated' : 'viaia-mark-svg'}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`bg-${uid}`} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0071E3" />
            <stop offset="55%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#14B8A6" />
          </linearGradient>
          <linearGradient id={`wing-${uid}`} x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0F7FA" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#bg-${uid})`} />
        <ellipse cx="24" cy="14" rx="22" ry="11" fill="#FFFFFF" opacity="0.14" />
        <path
          d="M16 22.5L29.6 46.8C30.4 48.2 32.4 48.2 33.2 46.8L48.5 18.8C49.1 17.7 47.9 16.5 46.8 17.2L31.9 26.8L20.1 19.6C18.1 18.4 14.9 20.5 16 22.5Z"
          fill={`url(#wing-${uid})`}
        />
        <path
          d="M32 10.5L33.4 14.6L37.5 16L33.4 17.4L32 21.5L30.6 17.4L26.5 16L30.6 14.6L32 10.5Z"
          fill="#FFFFFF"
        />
      </svg>
      {showWordmark && (
        <span className="viaia-wordmark">
          Via<span className="viaia-wordmark-ai">IA</span>
        </span>
      )}
    </span>
  );
};
