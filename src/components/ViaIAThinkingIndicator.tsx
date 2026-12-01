import React from 'react';
import { Car, Plane, Ship } from 'lucide-react';

interface ViaIAThinkingIndicatorProps {
  label?: string;
}

/**
 * Indicador animado de carregamento com ícones de viagem (avião, carro e barco)
 * deslizando suavemente em uma rota minimalista enquanto a ViaIA prepara a resposta.
 */
export const ViaIAThinkingIndicator: React.FC<ViaIAThinkingIndicatorProps> = ({
  label = 'Planejando sua viagem',
}) => {
  return (
    <div className="travel-thinking-pill" role="status" aria-live="polite" aria-label={label}>
      <div className="travel-motion-track" aria-hidden="true">
        <span className="travel-track-line" />
        <span className="travel-vehicle is-plane">
          <Plane size={14} strokeWidth={2.1} />
        </span>
        <span className="travel-vehicle is-car">
          <Car size={14} strokeWidth={2.1} />
        </span>
        <span className="travel-vehicle is-ship">
          <Ship size={14} strokeWidth={2.1} />
        </span>
      </div>

      <span className="thinking-line">{label}</span>
    </div>
  );
};
