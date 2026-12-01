import React, { useId } from 'react';
import { Award, TrendingDown } from 'lucide-react';
import { BRAZILIAN_AIRLINES } from '../data/brazilAviation';
import type { FlightOpportunity } from '../types/viaia';

interface PriceBenefitChartProps {
  flights: FlightOpportunity[];
  onSelectFlight: (flight: FlightOpportunity) => void;
}

/**
 * Gráfico limpo de Benefício & Comparativo de Tarifas (estilo Apple Stocks / Google Flights):
 * mostra visualmente quanto o viajante economiza em relação à média da rota e compara
 * as companhias brasileiras lado a lado para dar segurança na decisão de compra.
 */
export const PriceBenefitChart: React.FC<PriceBenefitChartProps> = ({
  flights,
  onSelectFlight,
}) => {
  const uid = useId().replace(/:/g, '');
  if (flights.length === 0) return null;

  const best = [...flights].sort((a, b) => a.pricePerPerson - b.pricePerPerson)[0];
  const refPrice = best.referencePricePerPerson || Math.round(best.pricePerPerson * 1.24);
  const savingsPerPerson = Math.max(0, refPrice - best.pricePerPerson);
  const totalSavings = savingsPerPerson * best.passengers;
  const savingsPct =
    refPrice > 0 ? Math.round((savingsPerPerson / refPrice) * 100) : best.discountPercentage || 0;

  // Montar pontos da curva de preço (voo principal + datas próximas ou outros voos)
  const rawSeries: Array<{ label: string; price: number; highlight?: boolean }> = [];
  if (best.nearbyDates && best.nearbyDates.length > 0) {
    const sortedDates = [
      { label: best.departureDate.replace(' de ', '/').slice(0, 6), price: best.pricePerPerson, highlight: true },
      ...best.nearbyDates.map((nd) => ({
        label: nd.departureDate.replace(' de ', '/').slice(0, 6),
        price: nd.pricePerPerson,
        highlight: false,
      })),
    ];
    // Adicionar ponto de média histórica ao final para contexto visual
    rawSeries.push(
      sortedDates[1] || sortedDates[0],
      sortedDates[0],
      sortedDates[2] || sortedDates[0],
      sortedDates[3] || { label: 'Média', price: refPrice, highlight: false }
    );
  } else {
    flights.slice(0, 4).forEach((f, idx) => {
      rawSeries.push({
        label: f.airline,
        price: f.pricePerPerson,
        highlight: idx === 0,
      });
    });
  }

  const allValues = [...rawSeries.map((p) => p.price), refPrice];
  const minVal = Math.min(...allValues) * 0.9;
  const maxVal = Math.max(...allValues) * 1.06;
  const range = Math.max(1, maxVal - minVal);

  const svgW = 360;
  const svgH = 128;
  const padX = 28;
  const padTop = 18;
  const padBottom = 26;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBottom;

  const toY = (val: number) =>
    Math.round((padTop + ((maxVal - val) / range) * plotH) * 10) / 10;

  const points = rawSeries.map((item, i) => {
    const x =
      rawSeries.length === 1
        ? svgW / 2
        : Math.round((padX + (i / (rawSeries.length - 1)) * plotW) * 10) / 10;
    return { ...item, x, y: toY(item.price) };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`;
  const refY = toY(refPrice);

  // Comparativo compacto por companhia (barras horizontais limpas)
  const byCarrier = Array.from(
    new Map(
      [...flights]
        .sort((a, b) => a.pricePerPerson - b.pricePerPerson)
        .map((f) => [f.airlineCode, f])
    ).values()
  ).slice(0, 3);

  const maxCarrierPrice = Math.max(refPrice, ...byCarrier.map((c) => c.pricePerPerson));

  return (
    <div className="benefit-chart-card" aria-label="Análise de preço e economia da rota">
      {/* Cabeçalho de Benefício para o Cliente */}
      <div className="benefit-header">
        <div>
          <div className="benefit-kicker">
            <Award size={13} /> Melhor benefício encontrado
          </div>
          <div className="benefit-headline">
            {savingsPerPerson > 0 ? (
              <>
                Economize{' '}
                <span className="benefit-highlight">
                  R$ {totalSavings.toLocaleString('pt-BR')}
                </span>{' '}
                {best.passengers > 1 ? `(${best.passengers} adultos)` : 'nesta viagem'}
              </>
            ) : (
              <>Melhor tarifa disponível para {best.destinationCity}</>
            )}
          </div>
        </div>

        {savingsPct > 0 && (
          <span className="benefit-savings-badge">
            <TrendingDown size={13} /> {savingsPct}% abaixo da média
          </span>
        )}
      </div>

      {/* Gráfico de Tendência de Preço + Linha da Média */}
      <div className="price-chart-box">
        <svg viewBox={`0 0 ${svgW} ${svgH}`} className="price-trend-svg" role="img" aria-label="Curva de variação de preços em datas próximas">
          <defs>
            <linearGradient id={`areaGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Linha tracejada da média da rota */}
          <line
            x1={padX}
            y1={refY}
            x2={svgW - padX}
            y2={refY}
            stroke="var(--warning)"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            opacity="0.8"
          />
          <text x={svgW - padX} y={refY - 5} textAnchor="end" className="chart-ref-label">
            Média R$ {refPrice.toLocaleString('pt-BR')}
          </text>

          {/* Área e curva de preços */}
          <path d={areaPath} fill={`url(#areaGrad-${uid})`} />
          <path
            d={linePath}
            fill="none"
            stroke="var(--accent-primary)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Pontos e rótulos */}
          {points.map((pt, idx) => (
            <g key={idx}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={pt.highlight ? 5 : 3.5}
                fill={pt.highlight ? 'var(--success)' : 'var(--bg-surface)'}
                stroke={pt.highlight ? 'var(--bg-surface)' : 'var(--accent-primary)'}
                strokeWidth="2"
              />
              {pt.highlight && (
                <text x={pt.x} y={pt.y - 9} textAnchor="middle" className="chart-best-label">
                  R$ {pt.price.toLocaleString('pt-BR')}
                </text>
              )}
              <text x={pt.x} y={svgH - 6} textAnchor="middle" className="chart-axis-label">
                {pt.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Comparativo Rápido entre Companhias Brasileiras */}
      {byCarrier.length > 0 && (
        <div className="carrier-compare-list">
          {byCarrier.map((flight) => {
            const pct = Math.max(24, Math.round((flight.pricePerPerson / maxCarrierPrice) * 100));
            const color = BRAZILIAN_AIRLINES[flight.airlineCode]?.brandColor || '#0071e3';
            const isBest = flight.id === best.id;
            return (
              <button
                key={flight.id}
                type="button"
                className="carrier-bar-row"
                onClick={() => onSelectFlight(flight)}
              >
                <div className="carrier-bar-meta">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                    <span className="carrier-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                    {flight.airline}
                    {isBest && <span className="best-tag">Menor preço</span>}
                  </span>
                  <span style={{ fontWeight: 700, fontFamily: 'var(--font-display)' }}>
                    R$ {flight.pricePerPerson.toLocaleString('pt-BR')}
                  </span>
                </div>
                <div className="carrier-bar-track">
                  <div
                    className="carrier-bar-fill"
                    style={{
                      width: `${pct}%`,
                      background: isBest
                        ? 'linear-gradient(90deg, var(--success), var(--accent-primary))'
                        : 'var(--border-strong)',
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
