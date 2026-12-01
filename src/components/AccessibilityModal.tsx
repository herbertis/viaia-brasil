import React, { useId } from 'react';
import {
  Contrast,
  Eye,
  Keyboard,
  RotateCcw,
  Sparkles,
  Type,
  Volume2,
} from 'lucide-react';
import { LightDismissDialog } from './LightDismissDialog';
import {
  DEFAULT_A11Y_SETTINGS,
  type AccessibilitySettings,
  type TextScale,
} from '../services/accessibilityService';

interface AccessibilityModalProps {
  open: boolean;
  settings: AccessibilitySettings;
  onChange: (next: AccessibilitySettings) => void;
  onClose: () => void;
}

export const AccessibilityModal: React.FC<AccessibilityModalProps> = ({
  open,
  settings,
  onChange,
  onClose,
}) => {
  const titleId = useId();

  const update = (patch: Partial<AccessibilitySettings>) => {
    onChange({ ...settings, ...patch });
  };

  return (
    <LightDismissDialog
      open={open}
      onClose={onClose}
      titleId={titleId}
      title="Acessibilidade e Inclusão"
      subtitle="Personalize voz, contraste, tamanho da fonte e animações para sua melhor experiência."
    >
      <div className="a11y-modal-body">
        {/* Tamanho do texto */}
        <div className="a11y-group">
          <div className="a11y-group-head">
            <Type size={16} aria-hidden="true" />
            <div>
              <strong>Tamanho do texto</strong>
              <span>Aumente a leitura em toda a ViaIA sem quebrar o layout.</span>
            </div>
          </div>

          <div className="a11y-scale-pills" role="group" aria-label="Tamanho do texto">
            {(
              [
                { id: 'normal', label: 'Padrão (100%)' },
                { id: 'large', label: 'Grande (115%)' },
                { id: 'xlarge', label: 'Extra grande (130%)' },
              ] as Array<{ id: TextScale; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.textScale === opt.id}
                className={`a11y-scale-btn ${settings.textScale === opt.id ? 'is-active' : ''}`}
                onClick={() => update({ textScale: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Toggles inclusivos */}
        <div className="a11y-toggles-list">
          <label className="a11y-toggle-row" htmlFor="a11y-auto-read">
            <span className="a11y-toggle-icon" aria-hidden="true">
              <Volume2 size={16} />
            </span>
            <span className="a11y-toggle-copy">
              <strong>Ler respostas em voz alta automaticamente</strong>
              <span>
                Ideal para pessoas com deficiência visual: a ViaIA narra cada resposta em português
                assim que conclui.
              </span>
            </span>
            <input
              id="a11y-auto-read"
              type="checkbox"
              checked={settings.autoReadAloud}
              onChange={(e) => update({ autoReadAloud: e.target.checked })}
            />
          </label>

          <label className="a11y-toggle-row" htmlFor="a11y-high-contrast">
            <span className="a11y-toggle-icon" aria-hidden="true">
              <Contrast size={16} />
            </span>
            <span className="a11y-toggle-copy">
              <strong>Alto contraste (WCAG AAA)</strong>
              <span>
                Reforça bordas, textos e anéis de foco no teclado para baixa visão.
              </span>
            </span>
            <input
              id="a11y-high-contrast"
              type="checkbox"
              checked={settings.highContrast}
              onChange={(e) => update({ highContrast: e.target.checked })}
            />
          </label>

          <label className="a11y-toggle-row" htmlFor="a11y-readable-spacing">
            <span className="a11y-toggle-icon" aria-hidden="true">
              <Eye size={16} />
            </span>
            <span className="a11y-toggle-copy">
              <strong>Espaçamento facilitado para leitura</strong>
              <span>
                Aumenta altura de linha e espaçamento entre palavras (auxílio para dislexia e baixa
                visão).
              </span>
            </span>
            <input
              id="a11y-readable-spacing"
              type="checkbox"
              checked={settings.readableSpacing}
              onChange={(e) => update({ readableSpacing: e.target.checked })}
            />
          </label>

          <label className="a11y-toggle-row" htmlFor="a11y-reduce-motion">
            <span className="a11y-toggle-icon" aria-hidden="true">
              <Sparkles size={16} />
            </span>
            <span className="a11y-toggle-copy">
              <strong>Reduzir animações e efeitos visuais</strong>
              <span>
                Pausa o globo giratório e as partículas flutuantes para maior conforto visual.
              </span>
            </span>
            <input
              id="a11y-reduce-motion"
              type="checkbox"
              checked={settings.reduceMotion}
              onChange={(e) => update({ reduceMotion: e.target.checked })}
            />
          </label>
        </div>

        {/* Atalhos de teclado */}
        <div className="a11y-shortcuts-box">
          <div className="a11y-shortcuts-head">
            <Keyboard size={15} aria-hidden="true" />
            <strong>Atalhos rápidos por teclado</strong>
          </div>
          <ul className="a11y-shortcuts-list">
            <li>
              <kbd>Alt</kbd> + <kbd>M</kbd> — Ativar ou parar o microfone por voz
            </li>
            <li>
              <kbd>Tab</kbd> — Navegar entre controles e revelar &ldquo;Ir para o conteúdo&rdquo;
            </li>
            <li>
              <kbd>Esc</kbd> — Fechar janelas ou interromper leitura em voz alta
            </li>
          </ul>
        </div>

        <div className="a11y-footer-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onChange(DEFAULT_A11Y_SETTINGS)}
          >
            <RotateCcw size={14} />
            <span>Restaurar padrão</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Concluir
          </button>
        </div>
      </div>
    </LightDismissDialog>
  );
};
