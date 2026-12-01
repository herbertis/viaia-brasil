import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  ExternalLink,
  KeyRound,
  Plane,
  Plug,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { BRAZILIAN_AIRLINES } from '../data/brazilAviation';
import type { IntegrationsPublicStatus, IntegrationTestResult } from '../types/viaia';
import { runIntegrationsTest, saveIntegrationsConfig } from '../services/apiClient';

interface IntegrationsHubProps {
  status: IntegrationsPublicStatus | null;
  onStatusUpdated: (next: IntegrationsPublicStatus) => void;
}

export const IntegrationsHub: React.FC<IntegrationsHubProps> = ({ status, onStatusUpdated }) => {
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(status?.ai.providers.gemini.model || 'gemini-3.1-flash-lite');
  const [groqApiKey, setGroqApiKey] = useState('');
  const [groqModel, setGroqModel] = useState(status?.ai.providers.groq.model || 'llama-3.3-70b-versatile');
  const [serpapiApiKey, setSerpapiApiKey] = useState('');
  const [searchapiApiKey, setSearchapiApiKey] = useState('');
  const [travelpayoutsApiToken, setTravelpayoutsApiToken] = useState('');

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<IntegrationTestResult[]>([]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);

    const patch: Record<string, string> = {
      geminiModel,
      groqModel,
    };
    if (geminiApiKey.trim()) patch.geminiApiKey = geminiApiKey.trim();
    if (groqApiKey.trim()) patch.groqApiKey = groqApiKey.trim();
    if (serpapiApiKey.trim()) patch.serpapiApiKey = serpapiApiKey.trim();
    if (searchapiApiKey.trim()) patch.searchapiApiKey = searchapiApiKey.trim();
    if (travelpayoutsApiToken.trim()) patch.travelpayoutsApiToken = travelpayoutsApiToken.trim();

    const resp = await saveIntegrationsConfig(patch);
    setSaving(false);

    if (resp.ok && resp.status) {
      onStatusUpdated(resp.status);
      setGeminiApiKey('');
      setGroqApiKey('');
      setSerpapiApiKey('');
      setSearchapiApiKey('');
      setTravelpayoutsApiToken('');
      setSaveMessage(
        'Credenciais salvas com segurança no servidor. Cache de voos limpo para buscar dados reais agora!'
      );
    } else {
      setSaveMessage(resp.error || 'Erro ao salvar credenciais no backend.');
    }
  };

  const handleClearKey = async (field: string) => {
    setSaving(true);
    const resp = await saveIntegrationsConfig({ [field]: '' });
    setSaving(false);
    if (resp.ok && resp.status) {
      onStatusUpdated(resp.status);
      setSaveMessage('Chave removida com sucesso.');
    }
  };

  const handleTestAll = async () => {
    setTesting(true);
    const resp = await runIntegrationsTest();
    setTesting(false);
    setTestResults(resp.results);
    if (resp.status) {
      onStatusUpdated(resp.status);
    }
  };

  const airlinesList = Object.values(BRAZILIAN_AIRLINES);

  return (
    <section aria-label="Central de Conexões de IA e APIs de Companhias Aéreas" style={{ display: 'grid', gap: '1.5rem' }}>
      {/* Cabeçalho Explicativo de Arquitetura */}
      <div className="card" style={{ padding: '1.5rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ maxWidth: '48rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
              <Plug size={22} style={{ color: 'var(--accent-primary)' }} />
              <h2 style={{ fontSize: '1.3rem' }}>Conexões Multi-IA &amp; APIs de Voos Reais (100% Grátis)</h2>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Todas as chaves ficam protegidas no proxy backend local (<code>server/data/viaia-integrations.json</code>,
              fora do Git) — nunca expostas no navegador. Conecte qualquer chave gratuita abaixo (sem cartão de crédito)
              para ativar <strong>IA real com roteamento automático</strong> e{' '}
              <strong>preços reais em tempo real de todas as companhias aéreas do Brasil</strong>.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleTestAll}
            disabled={testing}
          >
            <RefreshCw size={15} />
            {testing ? 'Testando conexões...' : 'Testar conexões ao vivo'}
          </button>
        </div>

        {/* Cadeia ativa de roteamento */}
        {status && (
          <div
            style={{
              marginTop: '1rem',
              padding: '0.85rem 1rem',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--bg-page)',
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.6rem',
              alignItems: 'center',
              fontSize: '0.82rem',
            }}
          >
            <strong style={{ color: 'var(--text-primary)' }}>Cadeia de IA (Ordem de Fallback):</strong>
            {status.ai.activeChain.map((item, idx) => (
              <span
                key={item}
                className={`badge ${idx === 0 && status.ai.primaryProvider !== 'local_nlu' ? 'badge-success' : 'badge-neutral'}`}
              >
                {idx + 1}. {item}
              </span>
            ))}
          </div>
        )}

        {/* Resultados do Teste Real */}
        {testResults.length > 0 && (
          <div style={{ marginTop: '1rem', display: 'grid', gap: '0.5rem' }}>
            {testResults.map((res) => (
              <div
                key={res.provider}
                style={{
                  padding: '0.65rem 0.9rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: res.ok ? 'var(--bg-success-soft)' : 'var(--bg-warning-soft)',
                  border: `1px solid ${res.ok ? 'var(--success-border)' : 'var(--warning-border)'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  fontSize: '0.825rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  {res.ok ? (
                    <CheckCircle2 size={16} style={{ color: 'var(--success)' }} />
                  ) : (
                    <XCircle size={16} style={{ color: 'var(--warning)' }} />
                  )}
                  <strong>{res.provider}</strong>
                  {res.modelOrSource && <span className="badge badge-neutral">{res.modelOrSource}</span>}
                  <span style={{ color: 'var(--text-secondary)' }}>{res.message}</span>
                </div>
                <span style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  {res.latencyMs}ms
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Formulário de Configuração das APIs Gratuitas */}
      <form onSubmit={handleSave} style={{ display: 'grid', gap: '1.5rem' }}>
        <div className="workspace-grid">
          {/* Bloco 1: APIs de Preços Reais de Voos */}
          <div className="card" style={{ padding: '1.35rem', display: 'grid', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Plane size={19} style={{ color: 'var(--accent-primary)' }} />
              <h3 style={{ fontSize: '1.05rem' }}>1. APIs Gratuitas de Preços Reais (Brasil)</h3>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Companhias brasileiras (LATAM, GOL, Azul, Abaeté) não oferecem API REST pública gratuita
              direta (exigem contrato B2B GDS/NDC pago). A arquitetura padrão de mercado sem custo usa
              agregadores gratuitos abaixo que retornam <strong>todas as companhias brasileiras em BRL</strong>:
            </p>

            {/* SerpApi Google Flights */}
            <div
              style={{
                padding: '0.9rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-page)',
                display: 'grid',
                gap: '0.45rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>SerpApi — Google Flights &amp; Google Hotels Live</strong>
                <span
                  className={`badge ${
                    status?.flights.providers.serpapi.configured ? 'badge-success' : 'badge-neutral'
                  }`}
                >
                  {status?.flights.providers.serpapi.configured
                    ? `Conectado (${status.flights.providers.serpapi.maskedKey})`
                    : 'Não configurado'}
                </span>
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <strong>250 buscas/mês GRÁTIS</strong> sem cartão. Uma única chave consulta{' '}
                <strong>Google Flights</strong> (LATAM, GOL, Azul, Abaeté) e{' '}
                <strong>Google Hotels Brasil</strong> (Booking, Decolar, Hoteis.com, pousadas e resorts) ao vivo em BRL.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="Cole sua SERPAPI_API_KEY gratuita..."
                  className="validated-input"
                  value={serpapiApiKey}
                  onChange={(e) => setSerpapiApiKey(e.target.value)}
                />
                {status?.flights.providers.serpapi.configured && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleClearKey('serpapiApiKey')}
                  >
                    Limpar
                  </button>
                )}
              </div>
              <a
                href="https://serpapi.com/users/sign_up"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
              >
                Gerar chave grátis na SerpApi <ExternalLink size={12} />
              </a>
            </div>

            {/* SearchApi.io Google Flights Live */}
            <div
              style={{
                padding: '0.9rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-page)',
                display: 'grid',
                gap: '0.45rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>SearchApi.io — Google Flights Live</strong>
                <span
                  className={`badge ${
                    status?.flights.providers.searchapi?.configured ? 'badge-success' : 'badge-neutral'
                  }`}
                >
                  {status?.flights.providers.searchapi?.configured
                    ? `Conectado (${status.flights.providers.searchapi.maskedKey})`
                    : 'Não configurado'}
                </span>
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <strong>100 buscas/mês GRÁTIS</strong> sem cartão de crédito. Retorna voos e preços
                em tempo real do Google Flights em BRL para todas as companhias brasileiras.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="Cole sua SEARCHAPI_API_KEY gratuita..."
                  className="validated-input"
                  value={searchapiApiKey}
                  onChange={(e) => setSearchapiApiKey(e.target.value)}
                />
                {status?.flights.providers.searchapi?.configured && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleClearKey('searchapiApiKey')}
                  >
                    Limpar
                  </button>
                )}
              </div>
              <a
                href="https://www.searchapi.io/users/sign_up"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
              >
                Gerar chave grátis na SearchApi.io <ExternalLink size={12} />
              </a>
            </div>

            {/* Travelpayouts / Aviasales Data API v3 */}
            <div
              style={{
                padding: '0.9rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                backgroundColor: 'var(--bg-page)',
                display: 'grid',
                gap: '0.45rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>Travelpayouts / Aviasales Data API v3</strong>
                <span
                  className={`badge ${
                    status?.flights.providers.travelpayouts.configured ? 'badge-success' : 'badge-neutral'
                  }`}
                >
                  {status?.flights.providers.travelpayouts.configured
                    ? `Conectado (${status.flights.providers.travelpayouts.maskedKey})`
                    : 'Não configurado'}
                </span>
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <strong>100% GRATUITA (até 600 req/min)</strong>. Retorna tarifas reais em BRL encontradas
                nas últimas 48h para voos domésticos brasileiros (LATAM, GOL, Azul) + deep-link direto.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="Cole seu TRAVELPAYOUTS_API_TOKEN gratuito..."
                  className="validated-input"
                  value={travelpayoutsApiToken}
                  onChange={(e) => setTravelpayoutsApiToken(e.target.value)}
                />
                {status?.flights.providers.travelpayouts.configured && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleClearKey('travelpayoutsApiToken')}
                  >
                    Limpar
                  </button>
                )}
              </div>
              <a
                href="https://www.travelpayouts.com/programs/100/tools/api"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
              >
                Obter token grátis na Travelpayouts <ExternalLink size={12} />
              </a>
            </div>

            {/* Open-Meteo Clima + OpenStreetMap Overpass + Portais de Hospedagem e Turismo */}
            <div
              style={{
                padding: '0.9rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--success-border)',
                backgroundColor: 'var(--bg-success-soft)',
                display: 'grid',
                gap: '0.35rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>Open-Meteo + OpenStreetMap Overpass + Ofertas de Turismo</strong>
                <span className="badge badge-success">Ativo (Grátis sem chave)</span>
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                Mapa real interativo via <strong>Leaflet + Esri Street / Dark Canvas / Satélite</strong> +{' '}
                <strong>GPS do navegador</strong>, clima 5 dias via <strong>Open-Meteo</strong>, restaurantes,
                bares, lojas e turismo ao vivo via <strong>OpenStreetMap Overpass API</strong> (100% grátis, sem API key)
                + rotas diretas no <strong>Google Maps</strong>, <strong>Booking</strong>, <strong>Civitatis</strong> e{' '}
                <strong>GetYourGuide</strong>.
              </p>
            </div>
          </div>

          {/* Bloco 2: Orquestrador Multi-IA (4 Provedores Gratuitos) */}
          <div className="card" style={{ padding: '1.35rem', display: 'grid', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Cpu size={19} style={{ color: 'var(--accent-primary)' }} />
              <h3 style={{ fontSize: '1.05rem' }}>2. IAs Interligadas (Fallback Automático Grátis)</h3>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Conecte uma ou mais IAs gratuitas abaixo. Se uma atingir o limite de taxa (RPM), o
              Orquestrador redireciona automaticamente para a próxima sem interromper o usuário.
            </p>

            {/* Google Gemini */}
            <div style={{ display: 'grid', gap: '0.35rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  Google Gemini (AI Studio — Grátis sem cartão)
                </label>
                <span className={`badge ${status?.ai.providers.gemini.configured ? 'badge-success' : 'badge-neutral'}`}>
                  {status?.ai.providers.gemini.configured
                    ? `Ativo (${status.ai.providers.gemini.maskedKey})`
                    : 'Opcional'}
                </span>
              </div>
              <div className="provider-input-grid">
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="GEMINI_API_KEY (AIza...)"
                  className="validated-input"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                />
                <input
                  type="text"
                  className="validated-input"
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  aria-label="Modelo Gemini"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: '0.76rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                >
                  Criar chave grátis no Google AI Studio <ExternalLink size={11} />
                </a>
                {status?.ai.providers.gemini.configured && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleClearKey('geminiApiKey')}>
                    Remover
                  </button>
                )}
              </div>
            </div>

            {/* Groq Cloud */}
            <div style={{ display: 'grid', gap: '0.35rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  Groq Cloud (Llama 3.3 70B Ultra-rápido — Grátis)
                </label>
                <span className={`badge ${status?.ai.providers.groq.configured ? 'badge-success' : 'badge-neutral'}`}>
                  {status?.ai.providers.groq.configured
                    ? `Ativo (${status.ai.providers.groq.maskedKey})`
                    : 'Opcional'}
                </span>
              </div>
              <div className="provider-input-grid">
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="GROQ_API_KEY (gsk_...)"
                  className="validated-input"
                  value={groqApiKey}
                  onChange={(e) => setGroqApiKey(e.target.value)}
                />
                <input
                  type="text"
                  className="validated-input"
                  value={groqModel}
                  onChange={(e) => setGroqModel(e.target.value)}
                  aria-label="Modelo Groq"
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <a
                  href="https://console.groq.com/keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: '0.76rem', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                >
                  Criar chave grátis na Groq <ExternalLink size={11} />
                </a>
                {status?.ai.providers.groq.configured && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleClearKey('groqApiKey')}>
                    Remover
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {saveMessage && (
          <div
            role="status"
            style={{
              padding: '0.85rem 1rem',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--bg-success-soft)',
              border: '1px solid var(--success-border)',
              color: 'var(--success)',
              fontSize: '0.85rem',
            }}
          >
            {saveMessage}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <KeyRound size={16} />
            {saving ? 'Salvando no servidor...' : 'Salvar integrações no servidor local'}
          </button>
        </div>
      </form>

      {/* Diretório de Todas as Companhias Aéreas do Brasil */}
      <div className="card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
          <ShieldCheck size={20} style={{ color: 'var(--accent-primary)' }} />
          <h3 style={{ fontSize: '1.1rem' }}>
            Malha Integrada: Todas as Companhias Aéreas Regulares do Brasil (ANAC)
          </h3>
        </div>
        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          Todas as 5 companhias aéreas regulares ativas no Brasil estão mapeadas com códigos IATA/ICAO,
          regras oficiais de bagagem, rotas nacionais e links diretos de emissão:
        </p>

        <div className="metrics-grid">
          {airlinesList.map((airline) => (
            <div
              key={airline.iata}
              style={{
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-subtle)',
                backgroundColor: airline.status === 'active' ? 'var(--bg-page)' : 'var(--bg-subtle)',
                opacity: airline.status === 'active' ? 1 : 0.72,
                display: 'grid',
                gap: '0.45rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  {airline.name}
                </strong>
                <span
                  className={`badge ${
                    airline.status === 'active' ? 'badge-success' : 'badge-warning'
                  }`}
                >
                  {airline.iata}
                  {airline.altIata ? `/${airline.altIata}` : ''} ·{' '}
                  {airline.status === 'active' ? 'Ativa' : 'Encerrada'}
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {airline.statusNote}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <strong>ICAO:</strong> {airline.icao} · <strong>Frota:</strong> {airline.fleetProfile}
              </div>
              {airline.hubs.length > 0 && (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  <strong>Hubs principais:</strong> {airline.hubs.join(', ')}
                </div>
              )}
              {airline.status === 'active' && (
                <a
                  href={airline.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--accent-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    marginTop: '0.2rem',
                  }}
                >
                  <Sparkles size={12} /> Portal oficial {airline.shortName} <ExternalLink size={12} />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
