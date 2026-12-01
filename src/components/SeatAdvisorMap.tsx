import React, { useMemo, useState } from 'react';
import { Armchair, Check, Eye, Info, Plane, Sparkles, Zap } from 'lucide-react';
import type { AirlineCode } from '../data/brazilAviation';
import { getAircraftSeatGuide, type SeatDetail } from '../data/aircraftSeats';

interface SeatAdvisorMapProps {
  defaultAirlineCode?: AirlineCode;
  destinationCity: string;
  selectedSeat?: SeatDetail | null;
  onSelectSeat?: (seat: SeatDetail) => void;
  compact?: boolean;
  /** Quando true (ex: modal de um voo específico da GOL), trava na companhia daquele voo e oculta as outras. */
  lockedToAirline?: boolean;
}

const AIRLINE_TABS: Array<{ code: AirlineCode; label: string; sub: string }> = [
  { code: 'LA', label: 'LATAM', sub: 'A320neo' },
  { code: 'G3', label: 'GOL', sub: '737 MAX' },
  { code: 'AD', label: 'Azul', sub: 'Embraer E2 (2-2)' },
];

function normalizeCabinCode(code?: AirlineCode): AirlineCode {
  if (code === 'G3') return 'G3';
  if (code === 'AD' || code === '2F') return 'AD';
  return 'LA';
}

export const SeatAdvisorMap: React.FC<SeatAdvisorMapProps> = ({
  defaultAirlineCode = 'LA',
  destinationCity,
  selectedSeat,
  onSelectSeat,
  compact = false,
  lockedToAirline = false,
}) => {
  const propCode = normalizeCabinCode(defaultAirlineCode);
  const [manualAirlineCode, setManualAirlineCode] = useState<AirlineCode | null>(null);
  const airlineCode: AirlineCode = lockedToAirline ? propCode : (manualAirlineCode ?? propCode);

  const guide = useMemo(
    () => getAircraftSeatGuide(airlineCode, destinationCity),
    [airlineCode, destinationCity]
  );

  const allSeats = useMemo(
    () => guide.rows.flatMap((r) => [...r.leftSeats, ...r.rightSeats]),
    [guide]
  );

  const [inspectedId, setInspectedId] = useState<string>('');

  const activeSeat = useMemo(() => {
    return (
      allSeats.find((s) => s.seatId === inspectedId) ||
      allSeats.find((s) => s.seatId === guide.recommendedSeatIds[0]) ||
      allSeats[0]
    );
  }, [allSeats, inspectedId, guide]);

  const handleSwitchAirline = (code: AirlineCode) => {
    if (lockedToAirline) return;
    setManualAirlineCode(code);
    const nextGuide = getAircraftSeatGuide(code, destinationCity);
    setInspectedId(nextGuide.recommendedSeatIds[0] || '2A');
  };

  return (
    <div className={`seat-advisor-wrap ${compact ? 'is-compact' : ''}`}>
      {/* Seletor de Aeronave / Companhia */}
      <div className="seat-advisor-top">
        <div>
          <div className="seat-advisor-title">
            <Armchair size={16} style={{ color: 'var(--accent-primary)' }} />
            <span>
              Mapa de Assentos &amp; Valores · {guide.airlineName} ({guide.aircraftName})
            </span>
          </div>
          <div className="seat-advisor-sub">
            {guide.layoutLabel} · Valores por trecho iguais às zonas oficiais da {guide.airlineName}
          </div>
        </div>

        {lockedToAirline ? (
          <span className="seat-airline-chip is-active" style={{ cursor: 'default' }}>
            <strong>{guide.airlineName}</strong>
            <span>{guide.aircraftName}</span>
          </span>
        ) : (
          <div className="seat-airline-switcher" role="group" aria-label="Escolher companhia aérea">
            {AIRLINE_TABS.map((tab) => (
              <button
                key={tab.code}
                type="button"
                className={`seat-airline-chip ${airlineCode === tab.code ? 'is-active' : ''}`}
                onClick={() => handleSwitchAirline(tab.code)}
              >
                <strong>{tab.label}</strong>
                <span>{tab.sub}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Dica de Ouro da Cabine */}
      <div className="seat-cabin-tip">
        <Sparkles size={14} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
        <span>{guide.cabinAdvantage}</span>
      </div>

      {/* Legenda Oficial por Faixa de Preço */}
      <div className="seat-legend-row">
        <span className="seat-legend-item">
          <i className="seat-dot is-comfort" /> {guide.legendPrices.comfort}
        </span>
        <span className="seat-legend-item">
          <i className="seat-dot is-front" /> {guide.legendPrices.front}
        </span>
        <span className="seat-legend-item">
          <i className="seat-dot is-std" /> {guide.legendPrices.standard}
        </span>
        <span className="seat-legend-item">
          <i className="seat-dot is-avoid" /> {guide.legendPrices.avoid}
        </span>
      </div>

      {/* Corpo: Fuselagem Interativa + Cartão de Inspeção */}
      <div className="seat-advisor-grid">
        <div className="cabin-fuselage" aria-label="Mapa interativo de assentos do avião">
          <div className="cabin-nose">
            <Plane size={13} /> Frente do Avião (Desembarque Rápido)
          </div>

          <div className="cabin-rows">
            {guide.rows.map((row) => (
              <div key={row.rowNumber} className="cabin-row-block">
                {row.sectionTag && (
                  <div className={`cabin-section-tag ${row.isExitRow ? 'is-exit' : ''}`}>
                    {row.sectionTag}
                    {row.sectionPriceRange ? ` · ${row.sectionPriceRange}` : ''}
                  </div>
                )}

                <div className={`cabin-seat-line ${row.isWingRow ? 'is-wing' : ''}`}>
                  <div className="seat-group">
                    {row.leftSeats.map((seat) => {
                      const isInspected = activeSeat?.seatId === seat.seatId;
                      const isChosen = selectedSeat?.seatId === seat.seatId;
                      return (
                        <button
                          key={seat.seatId}
                          type="button"
                          onClick={() => setInspectedId(seat.seatId)}
                          className={`seat-btn is-${seat.rating} ${isInspected ? 'is-inspected' : ''} ${
                            isChosen ? 'is-chosen' : ''
                          }`}
                          title={`${seat.seatId} — ${seat.zoneLabel} (~R$ ${seat.feePerSegment}/trecho)`}
                        >
                          <span className="seat-btn-code">{seat.seatId}</span>
                          <span className="seat-btn-price">R${seat.feePerSegment}</span>
                        </button>
                      );
                    })}
                  </div>

                  <span className="cabin-aisle-num">{row.rowNumber}</span>

                  <div className="seat-group">
                    {row.rightSeats.map((seat) => {
                      const isInspected = activeSeat?.seatId === seat.seatId;
                      const isChosen = selectedSeat?.seatId === seat.seatId;
                      return (
                        <button
                          key={seat.seatId}
                          type="button"
                          onClick={() => setInspectedId(seat.seatId)}
                          className={`seat-btn is-${seat.rating} ${isInspected ? 'is-inspected' : ''} ${
                            isChosen ? 'is-chosen' : ''
                          }`}
                          title={`${seat.seatId} — ${seat.zoneLabel} (~R$ ${seat.feePerSegment}/trecho)`}
                        >
                          <span className="seat-btn-code">{seat.seatId}</span>
                          <span className="seat-btn-price">R${seat.feePerSegment}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Painel de Análise do Assento Selecionado */}
        {activeSeat && (
          <div className="seat-inspector-card">
            <div className="seat-inspector-head">
              <div>
                <div className="seat-inspector-id">Assento {activeSeat.seatId}</div>
                <div className="seat-inspector-zone">{activeSeat.zoneLabel}</div>
              </div>
              <span
                className={`badge ${
                  activeSeat.rating === 'comfort'
                    ? 'badge-success'
                    : activeSeat.rating === 'front'
                    ? 'badge-accent'
                    : activeSeat.rating === 'avoid'
                    ? 'badge-warning'
                    : 'badge-neutral'
                }`}
              >
                {activeSeat.verdictTitle}
              </span>
            </div>

            <p className="seat-inspector-reason">{activeSeat.reason}</p>

            <div className="seat-specs-grid">
              <div className="seat-spec-box">
                <span>Espaço pernas</span>
                <strong>{activeSeat.legroomCm} cm</strong>
              </div>
              <div className="seat-spec-box">
                <span>Reclinação</span>
                <strong>{activeSeat.recline}</strong>
              </div>
              <div className="seat-spec-box">
                <span>Valor por trecho</span>
                <strong>~R$ {activeSeat.feePerSegment}</strong>
              </div>
            </div>

            <div className="seat-extra-notes">
              <div>
                <Eye size={13} /> <span>{activeSeat.viewTip}</span>
              </div>
              <div>
                <Zap size={13} /> <span>{activeSeat.power}</span>
              </div>
            </div>

            {onSelectSeat && (
              <button
                type="button"
                className={`btn btn-sm ${
                  selectedSeat?.seatId === activeSeat.seatId ? 'btn-secondary' : 'btn-primary'
                }`}
                onClick={() => onSelectSeat(activeSeat)}
                style={{ width: '100%', marginTop: '0.25rem' }}
              >
                {selectedSeat?.seatId === activeSeat.seatId ? (
                  <>
                    <Check size={14} /> Assento {activeSeat.seatId} no seu plano (+R${' '}
                    {activeSeat.feePerSegment * 2} ida/volta)
                  </>
                ) : (
                  <>
                    Escolher assento {activeSeat.seatId} (+R$ {activeSeat.feePerSegment * 2} ida/volta)
                  </>
                )}
              </button>
            )}

            <div className="seat-quick-picks">
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--text-muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                }}
              >
                <Info size={12} /> Melhores opções por valor:
              </span>
              {[...guide.recommendedSeatIds.slice(0, 2), ...guide.valueSeatIds.slice(0, 2)].map(
                (id) => (
                  <button
                    key={id}
                    type="button"
                    className={`mini-pill ${activeSeat.seatId === id ? 'is-selected-pill' : ''}`}
                    onClick={() => setInspectedId(id)}
                  >
                    {id}
                  </button>
                )
              )}
            </div>

            <p className="seat-pricing-disclaimer">{guide.pricingNote}</p>
          </div>
        )}
      </div>
    </div>
  );
};
