import React, { useState } from 'react';
import { Cookie, ShieldCheck } from 'lucide-react';
import { saveCookieConsent, type CookiePreferences } from '../services/cookieService';

interface CookieBannerProps {
  visible: boolean;
  initialPrefs?: CookiePreferences | null;
  onSave: (prefs: CookiePreferences) => void;
  onOpenPrivacy: () => void;
}

/**
 * Aviso compacto e não-bloqueante de cookies (LGPD), ocupando bem menos que 15%
 * da viewport, com escolhas claras sem dark patterns e preferências em <details>.
 */
export const CookieBanner: React.FC<CookieBannerProps> = ({
  visible,
  initialPrefs,
  onSave,
  onOpenPrivacy,
}) => {
  const [allowPrefs, setAllowPrefs] = useState(initialPrefs?.preferences ?? true);
  const [allowAnalytics, setAllowAnalytics] = useState(initialPrefs?.analytics ?? false);

  if (!visible) return null;

  const commit = (preferences: boolean, analytics: boolean) => {
    const payload: CookiePreferences = {
      essential: true,
      preferences,
      analytics,
      decidedAt: new Date().toISOString(),
    };
    saveCookieConsent(payload);
    onSave(payload);
  };

  return (
    <aside
      className="cookie-banner"
      role="region"
      aria-label="Aviso de cookies e privacidade"
    >
      <div className="cookie-banner-top">
        <div className="cookie-banner-copy">
          <span className="cookie-banner-icon" aria-hidden="true">
            <Cookie size={16} />
          </span>
          <p className="cookie-banner-text">
            Usamos cookies essenciais para manter seu tema, sessão e buscas no Brasil funcionando
            bem. Leia nossa{' '}
            <button
              type="button"
              className="cookie-privacy-link"
              onClick={onOpenPrivacy}
            >
              Política de Privacidade
            </button>
            .
          </p>
        </div>

        <div className="cookie-banner-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => commit(false, false)}
          >
            Apenas essenciais
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => commit(true, true)}
          >
            Aceitar todos
          </button>
        </div>
      </div>

      <details className="cookie-details">
        <summary className="cookie-details-summary">
          <ShieldCheck size={13} />
          <span>Personalizar cookies</span>
        </summary>
        <div className="cookie-details-body">
          <label className="cookie-check-row is-locked">
            <input type="checkbox" checked disabled />
            <span>
              <strong>Essenciais</strong> — necessários para segurança, login e funcionamento da
              ViaIA.
            </span>
          </label>
          <label className="cookie-check-row">
            <input
              type="checkbox"
              checked={allowPrefs}
              onChange={(e) => setAllowPrefs(e.target.checked)}
            />
            <span>
              <strong>Preferências</strong> — lembra modo claro/escuro e ajustes do assistente.
            </span>
          </label>
          <label className="cookie-check-row">
            <input
              type="checkbox"
              checked={allowAnalytics}
              onChange={(e) => setAllowAnalytics(e.target.checked)}
            />
            <span>
              <strong>Desempenho</strong> — ajuda a melhorar a qualidade das rotas nacionais.
            </span>
          </label>
          <div className="cookie-details-footer">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => commit(allowPrefs, allowAnalytics)}
            >
              Salvar preferências
            </button>
          </div>
        </div>
      </details>
    </aside>
  );
};
