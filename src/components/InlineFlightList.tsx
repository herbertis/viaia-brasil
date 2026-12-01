import React, { useState } from 'react';
import { ArrowUpRight, Plane, Sparkles } from 'lucide-react';
import { BRAZILIAN_AIRLINES, type AirlineCode } from '../data/brazilAviation';
import type { FlightOpportunity } from '../types/viaia';

interface InlineFlightListProps {
  flights: FlightOpportunity[];
  onSelectFlight: (flight: FlightOpportunity) => void;
}

export const InlineFlightList: React.FC<InlineFlightListProps> = ({
  flights,
  onSelectFlight,
}) => {
  const [selectedCarrier, setSelectedCarrier] = useState<AirlineCode | 'ALL'>('ALL');

  if (flights.length === 0) return null;

  const uniqueCarriers = Array.from(new Set(flights.map((f) => f.airlineCode)));
  const visibleFlights = flights.filter(
    (f) => selectedCarrier === 'ALL' || f.airlineCode === selectedCarrier
  );

  return (
    <div className="inline-flights-wrapper" aria-label="Voos encontrados pela ViaIA">
      {/* Cabeçalho super clean */}
      <div className="inline-flights-header">
        <span className="inline-flights-kicker">
          <Sparkles size={13} />
          Voos em tempo real
          {flights[0]?.isLivePrice && (
            <span className="badge badge-success" style={{ marginLeft: '0.35rem' }}>
              Ao vivo · BRL
            </span>
          )}
        </span>

        {uniqueCarriers.length > 1 && (
          <div className="inline-carrier-pills">
            <button
              type="button"
              className={`mini-pill ${selectedCarrier === 'ALL' ? 'is-active' : ''}`}
              onClick={() => setSelectedCarrier('ALL')}
            >
              Todas
            </button>
            {uniqueCarriers.map((code) => (
              <button
                key={code}
                type="button"
                className={`mini-pill ${selectedCarrier === code ? 'is-active' : ''}`}
                onClick={() => setSelectedCarrier(code)}
              >
                {BRAZILIAN_AIRLINES[code]?.shortName || code}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lista elegante estilo Apple Wallet / Google Travel */}
      <div className="inline-flights-stack">
        {visibleFlights.map((flight, index) => {
          const brandColor = BRAZILIAN_AIRLINES[flight.airlineCode]?.brandColor || '#0071e3';
          return (
            <button
              key={flight.id}
              type="button"
              className="flight-row-card"
              style={{ animationDelay: `${index * 65}ms` }}
              onClick={() => onSelectFlight(flight)}
            >
              {/* Esquerda: Companhia + Trechos Ida e Volta (estilo Google Voos / LATAM / GOL / Azul) */}
              <div className="flight-row-left">
                <div className="flight-carrier-line">
                  <span
                    className="carrier-dot"
                    style={{ backgroundColor: brandColor }}
                    aria-hidden="true"
                  />
                  <span className="flight-carrier-name">{flight.airline}</span>
                  <span className="flight-meta-sep">·</span>
                  <span className="flight-meta-sub">{flight.flightNumbers}</span>
                  {flight.aircraft && (
                    <>
                      <span className="flight-meta-sep">·</span>
                      <span className="flight-meta-sub">{flight.aircraft}</span>
                    </>
                  )}
                </div>

                {/* Trecho IDA */}
                <div className="flight-itinerary-line">
                  <span className="flight-leg-tag">Ida {flight.departureDate}</span>
                  <span className="flight-time-strong">{flight.departureTime}</span>
                  <span className="flight-iata-tag">{flight.originAirport}</span>
                  <span className="flight-path-dash" aria-hidden="true">
                    <Plane size={12} />
                  </span>
                  <span className="flight-time-strong">{flight.arrivalTime}</span>
                  <span className="flight-iata-tag">{flight.destinationCode}</span>
                  <span className="flight-duration-pill">
                    {flight.flightDurationOut} ·{' '}
                    {flight.isDirect
                      ? 'Direto'
                      : flight.connectionInfoOut || `${flight.stopsOut} esc.`}
                  </span>
                </div>

                {/* Trecho VOLTA (quando horários reais da volta estiverem presentes) */}
                {flight.returnDepartureTime && flight.returnArrivalTime && /^\d{2}:\d{2}$/.test(flight.returnDepartureTime) && (
                  <div className="flight-itinerary-line is-return-leg">
                    <span className="flight-leg-tag">Volta {flight.returnDate}</span>
                    <span className="flight-time-strong">{flight.returnDepartureTime}</span>
                    <span className="flight-iata-tag">{flight.destinationCode}</span>
                    <span className="flight-path-dash" aria-hidden="true">
                      <Plane size={12} style={{ transform: 'rotate(180deg)' }} />
                    </span>
                    <span className="flight-time-strong">{flight.returnArrivalTime}</span>
                    <span className="flight-iata-tag">{flight.originAirport}</span>
                    <span className="flight-duration-pill">
                      {flight.flightDurationBack} ·{' '}
                      {flight.stopsBack === 0
                        ? 'Direto'
                        : flight.connectionInfoBack || `${flight.stopsBack} esc.`}
                    </span>
                  </div>
                )}

                <div className="flight-city-caption">
                  {flight.originName} → {flight.destinationCity}, {flight.destinationState} ·{' '}
                  {flight.stayDays} dias
                </div>
              </div>

              {/* Direita: Preço limpo + seta */}
              <div className="flight-row-right">
                {flight.discountPercentage !== null && (
                  <span className="flight-discount-pill">-{flight.discountPercentage}%</span>
                )}
                <div className="flight-price-value">
                  R$ {flight.pricePerPerson.toLocaleString('pt-BR')}
                </div>
                <div className="flight-price-sub">
                  {flight.passengers > 1
                    ? `R$ ${flight.totalPrice.toLocaleString('pt-BR')} total`
                    : 'ida e volta'}
                </div>
                <span className="flight-open-cta">
                  Ver voo <ArrowUpRight size={13} />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
