import React, { useId, useState } from 'react';
import {
  Bell,
  Calendar,
  Clock,
  DollarSign,
  Edit3,
  Mail,
  Plane,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  ACTIVE_BRAZILIAN_AIRLINES,
  ALL_AIRPORT_LIST,
  BRAZILIAN_AIRLINES,
  BRAZILIAN_AIRPORTS,
  NORTHEAST_DEFAULT_CODES,
  type AirlineCode,
} from '../data/brazilAviation';
import type { DestinationCode, OriginAirport, TravelCriteria } from '../types/viaia';
import { validateCriteriaScope } from '../services/flightEngine';
import { isCriteriaCompleteForSummary } from '../services/aiAgent';
import { LightDismissDialog } from './LightDismissDialog';

interface AlertSummaryCardProps {
  criteria: TravelCriteria;
  onUpdateCriteria: (updated: TravelCriteria) => void;
  onActivateAlert: (finalCriteria: TravelCriteria) => void;
  isAlertActive: boolean;
  isSearching?: boolean;
}

const POPULAR_DEST_CODES = ['MCZ', 'REC', 'SSA', 'NAT', 'FOR', 'GIG', 'FLN', 'POA', 'BPS', 'IGU', 'MAO', 'BSB'];

export const AlertSummaryCard: React.FC<AlertSummaryCardProps> = ({
  criteria,
  onUpdateCriteria,
  onActivateAlert,
  isAlertActive,
  isSearching = false,
}) => {
  const emailInputId = useId();
  const editDialogTitleId = useId();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [showEmailAlertBox, setShowEmailAlertBox] = useState(Boolean(criteria.email));
  const [formError, setFormError] = useState<string | null>(null);
  const [draft, setDraft] = useState<TravelCriteria>(criteria);

  const openEditModal = () => {
    setDraft({
      origin: criteria.origin || 'GRU_CGH',
      destinations: criteria.destinations || 'ALL',
      period: criteria.period || 'Dezembro',
      flexibility: criteria.flexibility || 'flexible_month',
      minDays: criteria.minDays || 5,
      maxDays: criteria.maxDays || 7,
      passengers: criteria.passengers || 2,
      maxBudgetPerPerson: criteria.maxBudgetPerPerson ?? 1500,
      directFlightsOnly: criteria.directFlightsOnly,
      preferredAirlines: criteria.preferredAirlines || [],
      travelClass: 'economy',
      tripType: 'roundtrip',
      email: criteria.email || '',
      consentGiven: criteria.consentGiven,
    });
    setIsEditOpen(true);
  };

  const isReady = isCriteriaCompleteForSummary(criteria);

  const filledSteps = [
    Boolean(criteria.origin),
    Boolean(criteria.destinations && (criteria.destinations === 'ALL' || criteria.destinations.length > 0)),
    Boolean(criteria.period),
    Boolean(criteria.minDays && criteria.maxDays),
    Boolean(criteria.passengers),
    criteria.maxBudgetPerPerson !== null,
  ].filter(Boolean).length;
  const progressPct = Math.round((filledSteps / 6) * 100);

  const originCodeDisplay =
    criteria.origin === 'GRU_CGH'
      ? 'SAO'
      : criteria.origin || '---';

  const originCityDisplay =
    criteria.origin === 'GRU_CGH'
      ? 'GRU ou CGH'
      : criteria.origin && BRAZILIAN_AIRPORTS[criteria.origin]
        ? BRAZILIAN_AIRPORTS[criteria.origin].city
        : 'Origem a definir';

  const destCodeDisplay =
    criteria.destinations === 'ALL'
      ? 'NE+'
      : Array.isArray(criteria.destinations) && criteria.destinations.length > 0
        ? criteria.destinations.length === 1
          ? criteria.destinations[0]
          : `${criteria.destinations[0]}+${criteria.destinations.length - 1}`
        : '---';

  const destCityDisplay =
    criteria.destinations === 'ALL'
      ? 'Top 5 Nordeste'
      : Array.isArray(criteria.destinations) && criteria.destinations.length > 0
        ? criteria.destinations
            .map((c) => BRAZILIAN_AIRPORTS[c]?.city || c)
            .slice(0, 2)
            .join(', ')
        : 'Destino a definir';

  const formatDuration = (min: number | null, max: number | null) => {
    if (!min || !max) return 'A definir';
    if (min === max) return `${min} dias`;
    return `${min} a ${max} dias`;
  };

  const formatBudget = (b: number | 'REFERENCE' | null) => {
    if (b === null) return 'A definir';
    if (b === 'REFERENCE') return 'Referência da IA';
    return `até R$ ${b.toLocaleString('pt-BR')}`;
  };

  const formatAirlines = (airlines?: AirlineCode[]) => {
    if (!airlines || airlines.length === 0) {
      return 'Todas (LATAM, GOL, Azul, Conecta, Abaeté)';
    }
    return airlines.map((c) => BRAZILIAN_AIRLINES[c]?.shortName || c).join(', ');
  };

  const handleConfirmSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const validation = validateCriteriaScope(criteria);
    if (!validation.valid) {
      setFormError(validation.errors[0]);
      return;
    }

    const emailTrimmed = (criteria.email || '').trim();
    if (emailTrimmed) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
      if (!emailRegex.test(emailTrimmed)) {
        setFormError('Informe um e-mail válido ou deixe em branco para buscar agora sem e-mail.');
        return;
      }
    }

    onActivateAlert({
      ...criteria,
      email: emailTrimmed || 'viajante@viaia.brasil',
      consentGiven: true,
    });
  };

  const toggleDestinationInDraft = (code: DestinationCode) => {
    const currentList: DestinationCode[] =
      draft.destinations === 'ALL' || !draft.destinations
        ? [...NORTHEAST_DEFAULT_CODES]
        : [...draft.destinations];

    const exists = currentList.includes(code);
    let nextList = exists ? currentList.filter((c) => c !== code) : [...currentList, code];
    if (nextList.length === 0) nextList = [code];

    setDraft({ ...draft, destinations: nextList });
  };

  const toggleAirlineInDraft = (code: AirlineCode) => {
    const current = draft.preferredAirlines || [];
    const exists = current.includes(code);
    setDraft({
      ...draft,
      preferredAirlines: exists ? current.filter((c) => c !== code) : [...current, code],
    });
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCriteria(draft);
    setIsEditOpen(false);
  };

  return (
    <aside className="card boarding-pass-card" aria-label="Cartão de embarque da sua busca">
      {/* Cabeçalho estilo Cartão de Embarque Digital */}
      <div className="boarding-pass-header">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.92 }}>
            <Plane size={15} />
            Cartão de Viagem ViaIA
          </div>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '0.18rem 0.6rem',
              borderRadius: '999px',
              background: isReady ? 'rgba(16, 185, 129, 0.28)' : 'rgba(255, 255, 255, 0.2)',
              border: '1px solid rgba(255, 255, 255, 0.35)',
            }}
          >
            {isReady ? '✓ Pronto para decolar' : `${filledSteps}/6 detalhes`}
          </span>
        </div>

        {/* Visualização da Rota em Tempo Real */}
        <div className="route-display">
          <div style={{ minWidth: 0 }}>
            <div className="route-code">{originCodeDisplay}</div>
            <div className="route-city-sub">{originCityDisplay}</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.15rem', opacity: 0.95 }}>
            <Plane size={18} />
            <span style={{ fontSize: '0.66rem', fontWeight: 600 }}>
              {criteria.directFlightsOnly ? 'Direto' : 'Flexível'}
            </span>
          </div>

          <div style={{ textAlign: 'right', minWidth: 0 }}>
            <div className="route-code">{destCodeDisplay}</div>
            <div className="route-city-sub">{destCityDisplay}</div>
          </div>
        </div>

        {/* Barra de progresso */}
        <div>
          <div className="progress-track" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Corpo do Cartão de Embarque */}
      <div style={{ padding: '1.2rem 1.35rem 1.35rem', display: 'grid', gap: '1rem' }}>
        <dl
          style={{
            margin: 0,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.75rem',
            fontSize: '0.83rem',
          }}
        >
          <div style={{ padding: '0.6rem 0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-page)', border: '1px solid var(--border-subtle)' }}>
            <dt style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.15rem' }}>
              <Calendar size={12} /> Período
            </dt>
            <dd style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>
              {criteria.period || 'A definir'}
            </dd>
          </div>

          <div style={{ padding: '0.6rem 0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-page)', border: '1px solid var(--border-subtle)' }}>
            <dt style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.15rem' }}>
              <Clock size={12} /> Duração
            </dt>
            <dd style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>
              {formatDuration(criteria.minDays, criteria.maxDays)}
            </dd>
          </div>

          <div style={{ padding: '0.6rem 0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-page)', border: '1px solid var(--border-subtle)' }}>
            <dt style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.15rem' }}>
              <Users size={12} /> Viajantes
            </dt>
            <dd style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>
              {criteria.passengers
                ? `${criteria.passengers} ${criteria.passengers === 1 ? 'adulto' : 'adultos'}`
                : 'A definir'}
            </dd>
          </div>

          <div style={{ padding: '0.6rem 0.7rem', borderRadius: 'var(--radius-sm)', background: 'var(--bg-page)', border: '1px solid var(--border-subtle)' }}>
            <dt style={{ color: 'var(--text-muted)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem', marginBottom: '0.15rem' }}>
              <DollarSign size={12} /> Orçamento / pessoa
            </dt>
            <dd style={{ margin: 0, fontWeight: 600, color: 'var(--text-primary)' }}>
              {formatBudget(criteria.maxBudgetPerPerson)}
            </dd>
          </div>
        </dl>

        <div
          style={{
            padding: '0.65rem 0.8rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-page)',
            border: '1px solid var(--border-subtle)',
            fontSize: '0.78rem',
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          <ShieldCheck size={15} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
          <span>
            <strong>Companhias:</strong> {formatAirlines(criteria.preferredAirlines)}
          </span>
        </div>

        <form onSubmit={handleConfirmSearch} style={{ display: 'grid', gap: '0.85rem' }}>
          {/* Alerta por e-mail opcional (sem bloquear busca rápida!) */}
          <div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowEmailAlertBox((v) => !v)}
              style={{ padding: '0.2rem 0.4rem', fontSize: '0.78rem', color: 'var(--accent-primary)' }}
            >
              <Bell size={13} />
              {showEmailAlertBox
                ? 'Ocultar alerta por e-mail'
                : 'Opcional: avisar por e-mail se o preço cair'}
            </button>

            {showEmailAlertBox && (
              <div style={{ marginTop: '0.45rem' }}>
                <label
                  htmlFor={emailInputId}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.3rem', color: 'var(--text-secondary)' }}
                >
                  <Mail size={13} /> Seu e-mail para alertas de queda de preço
                </label>
                <input
                  id={emailInputId}
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com.br (opcional)"
                  className="validated-input"
                  value={criteria.email || ''}
                  onChange={(e) => onUpdateCriteria({ ...criteria, email: e.target.value })}
                />
              </div>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              style={{
                padding: '0.6rem 0.8rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-danger-soft)',
                border: '1px solid var(--danger-border)',
                color: 'var(--danger)',
                fontSize: '0.8rem',
              }}
            >
              {formError}
            </div>
          )}

          <div style={{ display: 'grid', gap: '0.55rem' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!isReady || isSearching}
              style={{ width: '100%' }}
            >
              {isSearching ? (
                <>
                  <progress
                    aria-label="Buscando passagens"
                    className="loading-spinner"
                    style={{
                      ['--spinner-color' as string]: '#ffffff',
                      ['--track-color' as string]: 'rgba(255,255,255,0.35)',
                    }}
                  />
                  Consultando companhias do Brasil...
                </>
              ) : (
                <>
                  <Search size={17} />
                  {isAlertActive ? 'Atualizar e ver voos agora' : 'Buscar voos agora'}
                </>
              )}
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={openEditModal}
              style={{ width: '100%' }}
            >
              <Edit3 size={15} />
              Ajustar detalhes manualmente
            </button>
          </div>
        </form>
      </div>

      {/* Modal de edição completa da malha brasileira */}
      <LightDismissDialog
        open={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        titleId={editDialogTitleId}
        title="Ajustar detalhes da sua viagem"
        subtitle="Personalize origem, destinos, companhias brasileiras, datas e orçamento."
      >
        <form onSubmit={handleSaveDraft} style={{ display: 'grid', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              Aeroporto de saída (Brasil)
            </label>
            <select
              value={draft.origin || 'GRU_CGH'}
              onChange={(e) => setDraft({ ...draft, origin: e.target.value as OriginAirport })}
              className="validated-input"
            >
              <option value="GRU_CGH">São Paulo — Guarulhos (GRU) ou Congonhas (CGH)</option>
              {ALL_AIRPORT_LIST.map((ap) => (
                <option key={ap.code} value={ap.code}>
                  {ap.city}/{ap.state} — {ap.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              Destinos no Brasil
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <button
                type="button"
                className="chip"
                style={
                  draft.destinations === 'ALL'
                    ? {
                        backgroundColor: 'var(--bg-accent-soft)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                        fontWeight: 600,
                      }
                    : undefined
                }
                onClick={() => setDraft({ ...draft, destinations: 'ALL' })}
              >
                Top 5 Nordeste
              </button>
              {POPULAR_DEST_CODES.map((code) => {
                const ap = BRAZILIAN_AIRPORTS[code];
                if (!ap) return null;
                const isSelected =
                  draft.destinations !== 'ALL' && (draft.destinations || []).includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    className="chip"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--bg-accent-soft)',
                            borderColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary)',
                            fontWeight: 600,
                          }
                        : undefined
                    }
                    onClick={() => toggleDestinationInDraft(code)}
                  >
                    {ap.city} ({code})
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              Companhias Aéreas Brasileiras
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <button
                type="button"
                className="chip"
                style={
                  !draft.preferredAirlines || draft.preferredAirlines.length === 0
                    ? {
                        backgroundColor: 'var(--bg-accent-soft)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                        fontWeight: 600,
                      }
                    : undefined
                }
                onClick={() => setDraft({ ...draft, preferredAirlines: [] })}
              >
                Todas do Brasil
              </button>
              {ACTIVE_BRAZILIAN_AIRLINES.map((airline) => {
                const active = (draft.preferredAirlines || []).includes(airline.iata);
                return (
                  <button
                    key={airline.iata}
                    type="button"
                    className="chip"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--bg-accent-soft)',
                            borderColor: 'var(--accent-primary)',
                            color: 'var(--accent-primary)',
                            fontWeight: 600,
                          }
                        : undefined
                    }
                    onClick={() => toggleAirlineInDraft(airline.iata)}
                  >
                    {airline.shortName} ({airline.iata})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-row-2">
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                Período desejado
              </label>
              <select
                value={draft.period || 'Dezembro'}
                onChange={(e) => setDraft({ ...draft, period: e.target.value })}
                className="validated-input"
              >
                <option value="Próximos 90 dias (datas flexíveis)">Próximos 90 dias (flexível)</option>
                <option value="Janeiro">Janeiro</option>
                <option value="Fevereiro">Fevereiro</option>
                <option value="Março">Março</option>
                <option value="Abril">Abril</option>
                <option value="Maio">Maio</option>
                <option value="Junho">Junho</option>
                <option value="Julho">Julho</option>
                <option value="Agosto">Agosto</option>
                <option value="Setembro">Setembro</option>
                <option value="Outubro">Outubro</option>
                <option value="Novembro">Novembro</option>
                <option value="Dezembro">Dezembro</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                Viajantes (Adultos)
              </label>
              <select
                value={draft.passengers || 2}
                onChange={(e) => setDraft({ ...draft, passengers: Number(e.target.value) })}
                className="validated-input"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'adulto' : 'adultos'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                Duração mínima (dias)
              </label>
              <input
                type="number"
                min={2}
                max={21}
                value={draft.minDays || 5}
                onChange={(e) => {
                  const val = Math.min(21, Math.max(2, Number(e.target.value) || 2));
                  setDraft({
                    ...draft,
                    minDays: val,
                    maxDays: Math.max(val, draft.maxDays || val),
                  });
                }}
                className="validated-input"
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                Duração máxima (dias)
              </label>
              <input
                type="number"
                min={2}
                max={21}
                value={draft.maxDays || 7}
                onChange={(e) => {
                  const val = Math.min(21, Math.max(2, Number(e.target.value) || 7));
                  setDraft({
                    ...draft,
                    maxDays: val,
                    minDays: Math.min(val, draft.minDays || val),
                  });
                }}
                className="validated-input"
              />
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.85rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={draft.directFlightsOnly}
              onChange={(e) => setDraft({ ...draft, directFlightsOnly: e.target.checked })}
              style={{ accentColor: 'var(--accent-primary)' }}
            />
            <span>Priorizar voos diretos (desmarque para incluir conexões)</span>
          </label>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              Orçamento máximo por pessoa (ida e volta)
            </label>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
              <input
                type="number"
                min={250}
                max={15000}
                step={50}
                disabled={draft.maxBudgetPerPerson === 'REFERENCE'}
                value={
                  typeof draft.maxBudgetPerPerson === 'number' ? draft.maxBudgetPerPerson : 1500
                }
                onChange={(e) =>
                  setDraft({ ...draft, maxBudgetPerPerson: Number(e.target.value) || 1500 })
                }
                className="validated-input"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setDraft({
                    ...draft,
                    maxBudgetPerPerson:
                      draft.maxBudgetPerPerson === 'REFERENCE' ? 1500 : 'REFERENCE',
                  })
                }
              >
                {draft.maxBudgetPerPerson === 'REFERENCE' ? 'Valor em R$' : 'Referência IA'}
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.65rem',
              marginTop: '0.5rem',
              paddingTop: '1rem',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <button type="button" className="btn btn-ghost" onClick={() => setIsEditOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary">
              Aplicar ao cartão
            </button>
          </div>
        </form>
      </LightDismissDialog>
    </aside>
  );
};
