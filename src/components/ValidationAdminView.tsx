import React from 'react';
import {
  Activity,
  Award,
  BarChart3,
  RefreshCw,
  ThumbsDown,
  Users,
} from 'lucide-react';
import type { TelemetryEventType, ValidationMetricsSummary } from '../types/viaia';

interface ValidationAdminViewProps {
  metrics: ValidationMetricsSummary;
  currentUserId: string;
  onResetSeed: () => void;
  onSimulateNewUserSession: () => void;
}

const EVENT_LABELS: Record<TelemetryEventType, string> = {
  alert_started: '1. Início da criação do alerta (alert_started)',
  alert_config_completed: '2. Conclusão da configuração (alert_config_completed)',
  alert_activated: '3. Ativação do monitoramento (alert_activated)',
  alert_sent: '4. Envio simulado do alerta por e-mail (alert_sent)',
  alert_opened: '5. Abertura do alerta de e-mail (alert_opened)',
  offer_viewed: '6. Visualização de uma oportunidade (offer_viewed)',
  offer_click_buy: '7. Clique em "Ver e comprar" (offer_click_buy)',
  offer_redirect: '8. Redirecionamento para companhia aérea (offer_redirect)',
  purchase_declared: '9. Compra declarada pelo usuário (purchase_declared)',
  offer_irrelevant: '10. Oferta marcada como irrelevante (offer_irrelevant)',
};

export const ValidationAdminView: React.FC<ValidationAdminViewProps> = ({
  metrics,
  currentUserId,
  onResetSeed,
  onSimulateNewUserSession,
}) => {
  const { rates } = metrics;

  const kpiCards = [
    {
      title: 'Taxa de conclusão do alerta',
      rate: rates.alertCompletionRate,
      badge: 'Configuração',
    },
    {
      title: 'Taxa de abertura dos alertas enviados',
      rate: rates.alertOpenRate,
      badge: 'Engajamento E-mail',
    },
    {
      title: 'Taxa de clique para visualizar ofertas',
      rate: rates.offerViewRate,
      badge: 'Interesse',
    },
    {
      title: 'Taxa de clique para comprar (Métrica Central)',
      rate: rates.coreBuyClickRate,
      badge: 'Métrica Central POC',
      highlight: true,
    },
    {
      title: 'Percentual de compras declaradas',
      rate: rates.declaredPurchaseRate,
      badge: 'Conversão Declarada',
    },
    {
      title: 'Percentual de ofertas irrelevantes',
      rate: rates.irrelevantOfferRate,
      badge: 'Rejeição / Feedback',
    },
  ];

  return (
    <section aria-label="Visão administrativa de indicadores da POC" style={{ display: 'grid', gap: '1.5rem' }}>
      {/* Cabeçalho da Visão Administrativa */}
      <div
        className="card"
        style={{
          padding: '1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
            <BarChart3 size={22} style={{ color: 'var(--accent-primary)' }} />
            <h2 style={{ fontSize: '1.3rem' }}>Indicadores de Validação da POC (Admin)</h2>
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
            Instrumentação com denominadores explícitos por <strong>usuários únicos</strong> (evita
            contabilizar cliques repetidos do mesmo usuário como novos convertidos). Sessão atual:{' '}
            <code>{currentUserId}</code>
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onSimulateNewUserSession}>
            <Users size={15} />
            Nova sessão de usuário
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onResetSeed}>
            <RefreshCw size={15} />
            Restaurar base demonstrativa
          </button>
        </div>
      </div>

      {/* Destaque da Métrica Central da POC */}
      <div
        className="card"
        style={{
          padding: '1.5rem',
          backgroundColor: 'var(--bg-accent-soft)',
          borderColor: 'var(--accent-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ maxWidth: '44rem' }}>
          <span className="badge badge-accent" style={{ marginBottom: '0.45rem' }}>
            <Award size={13} /> MÉTRICA CENTRAL DA POC
          </span>
          <h3 style={{ fontSize: '1.2rem', color: 'var(--text-primary)' }}>
            Percentual de usuários que recebem uma oportunidade e clicam para comprar
          </h3>
          <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
            Fórmula: <strong>{rates.coreBuyClickRate.numerator} usuários únicos</strong> que
            clicaram em “Ver e comprar” ÷{' '}
            <strong>{rates.coreBuyClickRate.denominator} usuários únicos</strong> que receberam ao
            menos uma oportunidade.
          </p>
        </div>

        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '2.5rem', fontWeight: 800, color: 'var(--accent-primary-hover)', lineHeight: 1 }}>
            {rates.coreBuyClickRate.value}%
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            ({rates.coreBuyClickRate.numerator} de {rates.coreBuyClickRate.denominator} usuários únicos)
          </div>
        </div>
      </div>

      {/* Grade com os 6 Indicadores Obrigatórios */}
      <div className="metrics-grid">
        {kpiCards.map((item, idx) => (
          <div
            key={idx}
            className="card"
            style={{
              padding: '1.25rem',
              border: item.highlight ? '2px solid var(--accent-primary)' : undefined,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div>
              <span className={`badge ${item.highlight ? 'badge-accent' : 'badge-neutral'}`}>
                {item.badge}
              </span>
              <h3 style={{ fontSize: '0.95rem', marginTop: '0.5rem' }}>{item.title}</h3>
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <strong style={{ fontSize: '1.85rem', color: 'var(--text-primary)' }}>
                  {item.rate.value}%
                </strong>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  ({item.rate.numerator} / {item.rate.denominator} usuários)
                </span>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                {item.rate.formula}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Funil Detalhado por Evento + Motivos de Irrelevância */}
      <div className="workspace-grid">
        <div className="card" style={{ padding: '1.35rem' }}>
          <h3 style={{ fontSize: '1.05rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Activity size={18} style={{ color: 'var(--accent-primary)' }} />
            Funil de Eventos Instrumentados (Usuários Únicos vs. Cliques Totais)
          </h3>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-strong)', textAlign: 'left' }}>
                  <th style={{ padding: '0.5rem 0.4rem' }}>Etapa / Evento</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>Usuários Únicos</th>
                  <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>Eventos Brutos</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(EVENT_LABELS) as TelemetryEventType[]).map((key) => (
                  <tr key={key} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.55rem 0.4rem', color: 'var(--text-secondary)' }}>
                      {EVENT_LABELS[key]}
                    </td>
                    <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right', fontWeight: 600 }}>
                      {metrics.countsByUser[key]}
                    </td>
                    <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right', color: 'var(--text-muted)' }}>
                      {metrics.rawEventCounts[key]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'grid', gap: '1.25rem' }}>
          {/* Motivos de ofertas irrelevantes */}
          <div className="card" style={{ padding: '1.35rem' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <ThumbsDown size={17} style={{ color: 'var(--danger)' }} />
              Motivos de Ofertas Marcadas como Irrelevantes
            </h3>
            {Object.keys(metrics.irrelevantReasonsBreakdown).length === 0 ? (
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Nenhuma oferta marcada como irrelevante até o momento.
              </p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.45rem', fontSize: '0.85rem' }}>
                {Object.entries(metrics.irrelevantReasonsBreakdown).map(([reason, count]) => (
                  <li
                    key={reason}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '0.45rem 0.65rem',
                      backgroundColor: 'var(--bg-page)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span>{reason}</span>
                    <strong>{count}x</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Últimos eventos registrados em tempo real */}
          <div className="card" style={{ padding: '1.35rem' }}>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.65rem' }}>
              Últimos Eventos Registrados (Tempo Real)
            </h3>
            <div style={{ maxHeight: '14rem', overflowY: 'auto', display: 'grid', gap: '0.4rem', fontSize: '0.78rem' }}>
              {metrics.recentEvents.slice(0, 10).map((evt) => (
                <div
                  key={evt.id}
                  style={{
                    padding: '0.4rem 0.6rem',
                    backgroundColor: 'var(--bg-page)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                  }}
                >
                  <div>
                    <strong>{evt.eventType}</strong> · <code>{evt.userId}</code>
                    {evt.metadata && (
                      <span style={{ color: 'var(--text-muted)', marginLeft: '0.35rem' }}>
                        {JSON.stringify(evt.metadata)}
                      </span>
                    )}
                  </div>
                  <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(evt.timestamp).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
