import React, { useId } from 'react';
import { Car, Plane, Ship } from 'lucide-react';
import { ViaIALogo } from './ViaIALogo';

/**
 * Emblema central tecnológico da ViaIA:
 * - Globo terrestre holográfico com meridianos em rotação contínua
 * - Órbitas circulares com Avião, Carro e Navio girando ao redor do núcleo ViaIA
 * - Aura respirante de IA viva pronta para conversar
 */
export const ViaIAGlobeHero: React.FC = () => {
  const uid = useId().replace(/:/g, '');

  return (
    <div className="viaia-globe-hero">
      <div className="viaia-globe-stage" aria-hidden="true">
        {/* Aura respirante de IA conversando */}
        <span className="globe-ai-aura" />
        <span className="globe-ai-pulse-ring is-one" />
        <span className="globe-ai-pulse-ring is-two" />

        {/* Globo terrestre wireframe tecnológico rodando */}
        <svg
          className="viaia-earth-svg"
          viewBox="0 0 220 220"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <radialGradient id={`sphere-${uid}`} cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="var(--accent-secondary)" stopOpacity="0.22" />
              <stop offset="55%" stopColor="var(--accent-primary)" stopOpacity="0.09" />
              <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.02" />
            </radialGradient>
            <linearGradient id={`ring-${uid}`} x1="20" y1="20" x2="200" y2="200" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0071e3" stopOpacity="0.55" />
              <stop offset="50%" stopColor="#0ea5e9" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.55" />
            </linearGradient>
            <clipPath id={`globe-clip-${uid}`}>
              <circle cx="110" cy="110" r="66" />
            </clipPath>
          </defs>

          {/* Órbitas externas pontilhadas */}
          <circle
            cx="110"
            cy="110"
            r="96"
            stroke={`url(#ring-${uid})`}
            strokeWidth="1"
            strokeDasharray="3 6"
            opacity="0.7"
          />
          <circle
            cx="110"
            cy="110"
            r="81"
            stroke={`url(#ring-${uid})`}
            strokeWidth="1"
            opacity="0.45"
          />

          {/* Esfera do Globo */}
          <circle
            cx="110"
            cy="110"
            r="66"
            fill={`url(#sphere-${uid})`}
            stroke={`url(#ring-${uid})`}
            strokeWidth="1.25"
          />

          {/* Paralelos (latitudes) e Meridianos (longitudes em rotação 3D) */}
          <g clipPath={`url(#globe-clip-${uid})`}>
            {/* Latitudes fixas */}
            <ellipse cx="110" cy="110" rx="66" ry="18" stroke="var(--accent-primary)" strokeOpacity="0.22" strokeWidth="1" />
            <ellipse cx="110" cy="84" rx="60" ry="12" stroke="var(--accent-primary)" strokeOpacity="0.16" strokeWidth="0.9" />
            <ellipse cx="110" cy="136" rx="60" ry="12" stroke="var(--accent-primary)" strokeOpacity="0.16" strokeWidth="0.9" />
            <line x1="44" y1="110" x2="176" y2="110" stroke="var(--accent-secondary)" strokeOpacity="0.2" strokeWidth="0.9" />

            {/* Meridianos que giram continuamente simulando rotação do globo da Terra */}
            <g className="globe-meridians-spin">
              <ellipse cx="110" cy="110" rx="18" ry="66" stroke="var(--accent-primary)" strokeOpacity="0.34" strokeWidth="1" className="globe-meridian m1" />
              <ellipse cx="110" cy="110" rx="40" ry="66" stroke="var(--accent-secondary)" strokeOpacity="0.28" strokeWidth="1" className="globe-meridian m2" />
              <ellipse cx="110" cy="110" rx="58" ry="66" stroke="var(--accent-primary)" strokeOpacity="0.22" strokeWidth="1" className="globe-meridian m3" />
              <line x1="110" y1="44" x2="110" y2="176" stroke="var(--accent-secondary)" strokeOpacity="0.26" strokeWidth="1" />
            </g>

            {/* Pontinhos de rota luminosos deslizando no globo */}
            <g className="globe-route-dots">
              <circle cx="88" cy="120" r="2.4" fill="#14b8a6" />
              <circle cx="122" cy="96" r="2.2" fill="#38bdf8" />
              <circle cx="136" cy="126" r="2" fill="#818cf8" />
              <path
                d="M88 120 Q 108 92 122 96 T 136 126"
                stroke="#2dd4bf"
                strokeOpacity="0.55"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
            </g>
          </g>
        </svg>

        {/* Órbita 1: Avião girando ao redor do globo */}
        <div className="globe-orbit is-plane">
          <span className="globe-orbit-node">
            <Plane size={13} strokeWidth={2.1} />
          </span>
        </div>

        {/* Órbita 2: Carro girando ao redor do globo */}
        <div className="globe-orbit is-car">
          <span className="globe-orbit-node">
            <Car size={13} strokeWidth={2.1} />
          </span>
        </div>

        {/* Órbita 3: Navio girando ao redor do globo */}
        <div className="globe-orbit is-ship">
          <span className="globe-orbit-node">
            <Ship size={13} strokeWidth={2.1} />
          </span>
        </div>

        {/* Núcleo central ViaIA flutuando diretamente sobre o globo */}
        <div className="viaia-globe-core">
          <ViaIALogo size={46} />
        </div>
      </div>
    </div>
  );
};
