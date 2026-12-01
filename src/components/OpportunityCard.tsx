import React, { useState } from 'react';
import {
  Briefcase,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Plane,
  Radio,
  Sparkles,
  ThumbsDown,
  TrendingDown,
} from 'lucide-react';
import { BRAZILIAN_AIRLINES } from '../data/brazilAviation';
import type {
  FlightOpportunity,
  IrrelevantReason,
  NearbyDateOption,
} from '../types/viaia';

interface OpportunityCardProps {
  opportunity: FlightOpportunity;
  onSelectForDetails: (opp: FlightOpportunity) => void;
  onKeepMonitoring: (opp: FlightOpportunity) => void;
  onDislikeOffer: (opp: FlightOpportunity, reason: IrrelevantReason, reasonLabel: string) => void;
  onApplyNearbyDate: (opp: FlightOpportunity, nearby: NearbyDateOption) => void;
}

const DISLIKE_REASONS: Array<{ code: IrrelevantReason; label: string }> = [
  { code: 'preco_alto', label: 'Preço ainda está alto' },
  { code: 'destino_indesejado', label: 'Destino indesejado' },
  { code: 'datas_inadequadas', label: 'Datas inadequadas' },
  { code: 'horario_ruim', label: 'Horário inadequado' },
];

export const OpportunityCard: React.FC<OpportunityCardProps> = ({
  opportunity,
  onSelectForDetails,
  onKeepMonitoring,
  onDislikeOffer,
  onApplyNearbyDate,
}) => {
  const [showNearbyDates, setShowNearbyDates] = useState(false);
  const [showDislikeForm, setShowDislikeForm] = useState(false);
  const [keepMonitoringAck, setKeepMonitoringAck] = useState(false);

  const airlineBrandColor =
    BRAZILIAN_AIRLINES[opportunity.airlineCode]?.brandColor || '#0284c7';

  const handleKeepMonitoringClick = () => {
    setKeepMonitoringAck(true);
    onKeepMonitoring(opportunity);
    setTimeout(() => setKeepMonitoringAck(false), 3000);
  };

  return (
    <article
      className="card"
      style={{
        padding: '1.25rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '0.95rem',
        position: 'relative',
        borderTop: `3px solid ${airlineBrandColor}`,
      }}
    >
      <div style={{ display: 'grid', gap: '0.85rem' }}>
        {/* Topo: Companhia + Selo de Fonte + Economia */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.45rem',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.78rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '0.55rem',
                height: '0.55rem',
                borderRadius: '50%',
                backgroundColor: airlineBrandColor,
              }}
            />
            {opportunity.airline}
            <span className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
              {opportunity.airlineCode}
            </span>
          </span>

          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {opportunity.isLivePrice ? (
              <span className="badge badge-success">
                <Radio size={11} /> Ao vivo
              </span>
            ) : (
              <span className="badge badge-neutral" title="Referência ANAC — confirme no link oficial">
                Ref. ANAC
              </span>
            )}
            {opportunity.discountPercentage !== null && (
              <span className="badge badge-success">
                <TrendingDown size={12} /> -{opportunity.discountPercentage}%
              </span>
            )}
          </div>
        </div>

        {/* Destino e Datas */}
        <div>
          <h3 style={{ fontSize: '1.12rem', color: 'var(--text-primary)' }}>
            {opportunity.destinationCity}{' '}
            <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '0.9rem' }}>
              ({opportunity.destinationState})
            </span>
          </h3>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.18rem' }}>
            {opportunity.departureDate} → {opportunity.returnDate} ·{' '}
            <strong>{opportunity.stayDays} dias</strong>
          </div>
        </div>

        {/* Barra Visual do Itinerário Aéreo */}
        <div className="ticket-route-bar">
          <div>
            <div className="ticket-time">{opportunity.departureTime}</div>
            <div className="ticket-airport">{opportunity.originAirport}</div>
          </div>

          <div className="ticket-flight-line">
            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              {opportunity.flightDurationOut}
            </span>
            <div className="ticket-line-track">
              <Plane size={14} />
            </div>
            <span style={{ fontSize: '0.7rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
              {opportunity.isDirect ? 'Voo direto' : `${opportunity.stopsOut} conexão`}
            </span>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div className="ticket-time">{opportunity.arrivalTime}</div>
            <div className="ticket-airport">{opportunity.destinationCode}</div>
          </div>
        </div>

        {/* Bloco de Preço */}
        <div
          style={{
            padding: '0.8rem 0.95rem',
            backgroundColor: 'var(--bg-accent-soft)',
            border: '1px solid var(--accent-border)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block' }}>
              {opportunity.isLivePrice ? 'Por pessoa (ida e volta)' : 'Estimativa / pessoa'}
            </span>
            <strong
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.48rem',
                color: 'var(--accent-primary)',
                letterSpacing: '-0.02em',
              }}
            >
              R$ {opportunity.pricePerPerson.toLocaleString('pt-BR')}
            </strong>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block' }}>
              Total ({opportunity.passengers} {opportunity.passengers === 1 ? 'adulto' : 'adultos'})
            </span>
            <strong style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>
              R$ {opportunity.totalPrice.toLocaleString('pt-BR')}
            </strong>
          </div>
        </div>

        {/* Detalhe compacto de bagagem */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.4rem',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
          }}
        >
          <Briefcase size={14} style={{ color: 'var(--text-muted)', flexShrink: 0, marginTop: '0.15rem' }} />
          <span>{opportunity.baggagePolicy}</span>
        </div>

        {/* Parecer acolhedor da IA */}
        <div
          style={{
            padding: '0.75rem 0.85rem',
            backgroundColor: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.8rem',
            color: 'var(--text-secondary)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.35rem',
              fontWeight: 600,
              color: 'var(--text-primary)',
              marginBottom: '0.25rem',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Sparkles size={13} style={{ color: 'var(--accent-primary)' }} />
              Dica da ViaIA
            </span>
            {opportunity.aiProviderUsed && (
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                {opportunity.aiProviderUsed}
              </span>
            )}
          </div>
          <p>{opportunity.aiExplanation}</p>
        </div>

        {/* Datas próximas expansíveis */}
        {showNearbyDates && opportunity.nearbyDates.length > 0 && (
          <div
            style={{
              padding: '0.75rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-strong)',
              backgroundColor: 'var(--bg-page)',
              fontSize: '0.8rem',
              display: 'grid',
              gap: '0.4rem',
            }}
          >
            <div style={{ fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Datas próximas</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowNearbyDates(false)}
                style={{ padding: '0.1rem 0.4rem' }}
              >
                Fechar
              </button>
            </div>
            {opportunity.nearbyDates.map((nd) => (
              <div
                key={nd.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.45rem 0.6rem',
                  backgroundColor: 'var(--bg-surface)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <strong>
                    {nd.departureDate} – {nd.returnDate}
                  </strong>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    R$ {nd.pricePerPerson.toLocaleString('pt-BR')}/pessoa (+R$ {nd.differenceFromMain})
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onApplyNearbyDate(opportunity, nd);
                    setShowNearbyDates(false);
                  }}
                >
                  Usar
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Feedback rápido */}
        {showDislikeForm && (
          <div
            style={{
              padding: '0.75rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--danger-border)',
              backgroundColor: 'var(--bg-danger-soft)',
              fontSize: '0.8rem',
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--danger)', marginBottom: '0.45rem' }}>
              Me conta por que não curtiu esta opção:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {DISLIKE_REASONS.map((r) => (
                <button
                  key={r.code}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    onDislikeOffer(opportunity, r.code, r.label);
                    setShowDislikeForm(false);
                  }}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Ações do Bilhete */}
      <div style={{ display: 'grid', gap: '0.45rem' }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onSelectForDetails(opportunity)}
          style={{ width: '100%' }}
        >
          <ExternalLink size={16} />
          Ver detalhes e comprar ao vivo
        </button>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.4rem' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={opportunity.nearbyDates.length === 0}
            onClick={() => setShowNearbyDates((v) => !v)}
          >
            <Calendar size={14} />
            Datas
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleKeepMonitoringClick}
          >
            {keepMonitoringAck ? (
              <>
                <Check size={14} /> Salvo
              </>
            ) : (
              <>
                <Clock size={14} /> Vigiar
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowDislikeForm((v) => !v)}
            aria-label="Não gostei desta oferta"
            title="Não gostei desta oferta"
            style={{ color: 'var(--text-muted)', padding: '0.44rem 0.6rem' }}
          >
            <ThumbsDown size={14} />
          </button>
        </div>
      </div>
    </article>
  );
};
