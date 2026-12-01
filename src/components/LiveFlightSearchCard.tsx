import React from 'react';
import { Calendar, ExternalLink, Globe, Plane, Users } from 'lucide-react';
import { buildRealBookingLinks } from '../data/brazilAviation';
import type { LiveFlightSearchSummary } from '../types/viaia';

interface LiveFlightSearchCardProps {
  summary: LiveFlightSearchSummary;
}

/**
 * Painel de Consulta Direta em Tempo Real (ZERO dados simulados / ZERO pedido de API ao usuário):
 * exibe links verificados (Google Voos tfs, Kayak BR, Skyscanner BR, LATAM, GOL, Azul)
 * pré-carregados com a rota, datas exatas e número de adultos em BRL.
 */
export const LiveFlightSearchCard: React.FC<LiveFlightSearchCardProps> = ({ summary }) => {
  const safeLinks = buildRealBookingLinks({
    origin: summary.originCode,
    destination: summary.destinationCode,
    departureDateIso: summary.departureDateIso,
    returnDateIso: summary.returnDateIso,
    passengers: summary.passengers,
    airlineCode: 'LA',
    liveExternalUrl: summary.links?.googleFlightsUrl,
  });

  return (
    <section className="live-flight-card" aria-label="Consulta de passagens em tempo real">
      <div className="live-flight-top">
        <div>
          <div className="route-map-kicker">
            <span className="live-pulse-dot" aria-hidden="true" />
            Passagens em tempo real (BRL)
          </div>
          <div className="route-map-title">
            {summary.originCode} → {summary.destinationCity} ({summary.destinationCode})
          </div>
        </div>

        <div className="route-map-kpis">
          <span className="route-kpi-chip">
            <Calendar size={12} /> {summary.departureDatePt} → {summary.returnDatePt} ({summary.stayDays}d)
          </span>
          <span className="route-kpi-chip">
            <Users size={12} /> {summary.passengers}{' '}
            {summary.passengers === 1 ? 'adulto' : 'adultos'}
          </span>
        </div>
      </div>

      <p className="live-flight-notice">{summary.notice}</p>

      {/* Links Reais Verificados (Rota + Datas Exatas + Passageiros pré-preenchidos) */}
      <div className="live-flight-primary-grid">
        <a
          href={safeLinks.googleFlightsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary btn-sm"
        >
          <Globe size={14} />
          Ver tarifas no Google Voos ({summary.originCode} → {summary.destinationCode})
          <ExternalLink size={13} />
        </a>

        <a
          href={safeLinks.kayakUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary btn-sm"
        >
          Kayak Brasil (menor preço) <ExternalLink size={13} />
        </a>

        <a
          href={safeLinks.skyscannerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary btn-sm"
        >
          Skyscanner Brasil <ExternalLink size={13} />
        </a>
      </div>

      {/* Portais Oficiais das Companhias Brasileiras (Zero 404!) */}
      <div className="hotel-portals-bar">
        <span className="hotel-portals-label">
          <Plane size={11} style={{ display: 'inline', marginRight: '0.2rem' }} />
          Companhias oficiais:
        </span>
        <a
          href={safeLinks.latamUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mini-pill"
        >
          LATAM Brasil <ExternalLink size={11} />
        </a>
        <a
          href={safeLinks.golUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mini-pill"
        >
          GOL <ExternalLink size={11} />
        </a>
        <a
          href={safeLinks.azulUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mini-pill"
        >
          Azul <ExternalLink size={11} />
        </a>
      </div>
    </section>
  );
};
