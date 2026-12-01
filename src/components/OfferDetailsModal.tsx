import React, { useId, useState } from 'react';
import {
  Armchair,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Globe,
  Plane,
} from 'lucide-react';
import { buildRealBookingLinks } from '../data/brazilAviation';
import { getDestinationVisual } from '../data/destinationVisuals';
import type { FlightOpportunity, PurchaseOutcome } from '../types/viaia';
import { LightDismissDialog } from './LightDismissDialog';
import { SeatAdvisorMap } from './SeatAdvisorMap';

interface OfferDetailsModalProps {
  opportunity: FlightOpportunity | null;
  onClose: () => void;
  onRedirectToAirline: (opp: FlightOpportunity) => void;
  onDeclareOutcome: (
    opp: FlightOpportunity,
    outcome: PurchaseOutcome,
    outcomeLabel: string,
    stopMonitoring: boolean
  ) => void;
}

const OUTCOME_OPTIONS: Array<{ code: PurchaseOutcome; label: string; description: string }> = [
  {
    code: 'bought',
    label: 'Comprei a passagem',
    description: 'Registrar viagem confirmada.',
  },
  {
    code: 'unavailable',
    label: 'O preço mudou',
    description: 'A tarifa alterou no site externo.',
  },
  {
    code: 'waiting',
    label: 'Vou aguardar',
    description: 'Continuar acompanhando novas ofertas.',
  },
  {
    code: 'evaluating',
    label: 'Ainda estou decidindo',
    description: 'Combinando datas ou acompanhantes.',
  },
];

export const OfferDetailsModal: React.FC<OfferDetailsModalProps> = ({
  opportunity,
  onClose,
  onRedirectToAirline,
  onDeclareOutcome,
}) => {
  const titleId = useId();
  const [hasRedirected, setHasRedirected] = useState(false);
  const [selectedOutcome, setSelectedOutcome] = useState<PurchaseOutcome | null>(null);
  const [stopMonitoringChoice, setStopMonitoringChoice] = useState(true);
  const [submittedDeclaration, setSubmittedDeclaration] = useState(false);
  const [showSeatAdvisor, setShowSeatAdvisor] = useState(false);

  if (!opportunity) return null;

  const visual = getDestinationVisual(opportunity.destinationCode);
  // Recalcula sempre os links oficiais brasileiros (LATAM/GOL/Azul + Google Voos/Kayak BR/Skyscanner BR),
  // garantindo que nunca redirecione para sites estrangeiros mesmo em conversas antigas em cache.
  const links = buildRealBookingLinks({
    origin: opportunity.originAirport,
    destination: opportunity.destinationCode,
    departureDateIso: opportunity.departureDateIso,
    returnDateIso: opportunity.returnDateIso,
    passengers: opportunity.passengers,
    airlineCode: opportunity.airlineCode,
    directOnly: opportunity.isDirect,
    liveExternalUrl: opportunity.bookingLinks?.googleFlightsUrl,
  });

  const handleClose = () => {
    setHasRedirected(false);
    setSelectedOutcome(null);
    setSubmittedDeclaration(false);
    setShowSeatAdvisor(false);
    onClose();
  };

  const handleOpenExternal = (url: string) => {
    onRedirectToAirline(opportunity);
    setHasRedirected(true);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleConfirmOutcome = () => {
    if (!selectedOutcome) return;
    const found = OUTCOME_OPTIONS.find((o) => o.code === selectedOutcome);
    if (!found) return;
    onDeclareOutcome(
      opportunity,
      selectedOutcome,
      found.label,
      selectedOutcome === 'bought' ? stopMonitoringChoice : false
    );
    setSubmittedDeclaration(true);
  };

  return (
    <LightDismissDialog
      open={Boolean(opportunity)}
      onClose={handleClose}
      titleId={titleId}
      title={`${opportunity.originAirport} → ${opportunity.destinationCity} (${opportunity.destinationCode})`}
      subtitle={`${opportunity.airline} · ${opportunity.departureDate} a ${opportunity.returnDate} · ${opportunity.stayDays} dias`}
    >
      {!hasRedirected ? (
        <div style={{ display: 'grid', gap: '1.15rem' }}>
          {/* Foto editorial do destino no topo do modal */}
          {visual && (
            <div className="modal-hero-photo">
              <img src={visual.image} alt={`${visual.city}, ${visual.state}`} />
              <div className="modal-hero-overlay">
                <span className="modal-hero-city">
                  {visual.city}, {visual.state}
                </span>
                <span className="modal-hero-sub">{visual.subtitle}</span>
              </div>
            </div>
          )}

          {/* Itinerário Limpo */}
          <div className="sheet-surface">
            <div className="flight-legs-grid" style={{ fontSize: '0.86rem' }}>
              <div>
                <div className="sheet-label">Ida · {opportunity.departureDate}</div>
                <div style={{ fontWeight: 600, fontSize: '1.05rem', marginTop: '0.15rem' }}>
                  {opportunity.departureTime} → {opportunity.arrivalTime}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                  {opportunity.originName} → {opportunity.destinationCity} ({opportunity.destinationCode})
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '0.15rem' }}>
                  {opportunity.flightDurationOut} ·{' '}
                  {opportunity.isDirect
                    ? 'Voo direto'
                    : opportunity.connectionInfoOut || `${opportunity.stopsOut} conexão`}
                  {opportunity.aircraft ? ` · ${opportunity.aircraft}` : ''}
                </div>
              </div>

              <div>
                <div className="sheet-label">Volta · {opportunity.returnDate}</div>
                <div style={{ fontWeight: 600, fontSize: '1.05rem', marginTop: '0.15rem' }}>
                  {opportunity.returnDepartureTime && /^\d{2}:\d{2}$/.test(opportunity.returnDepartureTime)
                    ? `${opportunity.returnDepartureTime} → ${opportunity.returnArrivalTime}`
                    : 'Horários de volta disponíveis no site'}
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                  {opportunity.destinationCity} ({opportunity.destinationCode}) → {opportunity.originName}
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', marginTop: '0.15rem' }}>
                  {opportunity.flightDurationBack} ·{' '}
                  {opportunity.stopsBack === 0
                    ? 'Voo direto'
                    : opportunity.connectionInfoBack || `${opportunity.stopsBack} conexão`}{' '}
                  · Classe {opportunity.travelClass}
                </div>
              </div>
            </div>
          </div>

          {/* Bagagem & Melhores Assentos */}
          <div className="sheet-surface" style={{ fontSize: '0.84rem', display: 'grid', gap: '0.6rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600 }}>
                <Briefcase size={15} style={{ color: 'var(--accent-primary)' }} />
                Bagagem incluída ({opportunity.airline})
              </div>
              <button
                type="button"
                className="mini-pill"
                onClick={() => setShowSeatAdvisor((prev) => !prev)}
              >
                <Armchair size={12} />
                {showSeatAdvisor ? 'Ocultar mapa de assentos' : 'Ver melhores assentos'}
              </button>
            </div>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>{opportunity.baggagePolicy}</p>

            {showSeatAdvisor && (
              <div style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--border-subtle)' }}>
                <SeatAdvisorMap
                  key={opportunity.id}
                  defaultAirlineCode={opportunity.airlineCode}
                  destinationCity={opportunity.destinationCity}
                  compact
                  lockedToAirline
                />
              </div>
            )}
          </div>

          {/* Preço & Botões de Emissão Real */}
          <div className="sheet-cta-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  Por pessoa: <strong>R$ {opportunity.pricePerPerson.toLocaleString('pt-BR')}</strong>
                </div>
                <div style={{ fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                  R$ {opportunity.totalPrice.toLocaleString('pt-BR')}{' '}
                  <span style={{ fontSize: '0.82rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                    ({opportunity.passengers} {opportunity.passengers === 1 ? 'adulto' : 'adultos'})
                  </span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                  {opportunity.referenceSourceNote} · tarifas variam em tempo real no site emissor
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleOpenExternal(links.primaryAirlineUrl)}
                autoFocus
              >
                {links.primaryLabel}
                <ExternalLink size={15} />
              </button>
            </div>

            <div className="sheet-compare-row">
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                <Globe size={13} /> Abrir com rota e datas exatas:
              </span>
              <button
                type="button"
                className="mini-pill"
                onClick={() => handleOpenExternal(links.googleFlightsUrl)}
              >
                Google Voos <ExternalLink size={11} />
              </button>
              <button
                type="button"
                className="mini-pill"
                onClick={() => handleOpenExternal(links.kayakUrl)}
              >
                Kayak BR <ExternalLink size={11} />
              </button>
              <button
                type="button"
                className="mini-pill"
                onClick={() => handleOpenExternal(links.skyscannerUrl)}
              >
                Skyscanner BR <ExternalLink size={11} />
              </button>
              <button
                type="button"
                className="mini-pill"
                onClick={() => handleOpenExternal(links.latamUrl)}
              >
                LATAM <ExternalLink size={11} />
              </button>
              <button
                type="button"
                className="mini-pill"
                onClick={() => handleOpenExternal(links.golUrl)}
              >
                GOL <ExternalLink size={11} />
              </button>
              <button
                type="button"
                className="mini-pill"
                onClick={() => handleOpenExternal(links.azulUrl)}
              >
                Azul <ExternalLink size={11} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div className="sheet-surface" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
            <Plane size={16} style={{ color: 'var(--accent-primary)' }} />
            <span>A busca foi aberta em uma nova aba. Como foi lá?</span>
          </div>

          {!submittedDeclaration ? (
            <>
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                {OUTCOME_OPTIONS.map((option) => {
                  const active = selectedOutcome === option.code;
                  return (
                    <label
                      key={option.code}
                      className={`outcome-option ${active ? 'is-active' : ''}`}
                    >
                      <input
                        type="radio"
                        name="purchaseOutcome"
                        checked={active}
                        onChange={() => setSelectedOutcome(option.code)}
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{option.label}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {option.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {selectedOutcome === 'bought' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={stopMonitoringChoice}
                    onChange={(e) => setStopMonitoringChoice(e.target.checked)}
                  />
                  <span>Pausar alertas para esta viagem após confirmar</span>
                </label>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                <button type="button" className="btn btn-ghost" onClick={handleClose}>
                  Voltar
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!selectedOutcome}
                  onClick={handleConfirmOutcome}
                >
                  Confirmar
                  <ArrowRight size={15} />
                </button>
              </div>
            </>
          ) : (
            <div className="sheet-surface" style={{ textAlign: 'center', padding: '1.5rem' }}>
              <CheckCircle2 size={28} style={{ color: 'var(--success)', marginBottom: '0.5rem' }} />
              <h3 style={{ fontSize: '1.05rem' }}>Registrado!</h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
                Obrigado pelo retorno — continue conversando com a ViaIA sempre que precisar.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleClose}
                style={{ marginTop: '1rem' }}
              >
                Voltar à conversa
              </button>
            </div>
          )}
        </div>
      )}
    </LightDismissDialog>
  );
};
