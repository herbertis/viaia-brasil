import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cookie,
  Database,
  Lock,
  MapPin,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface PrivacyPolicyPageProps {
  onBackHome: () => void;
  onOpenCookieSettings: () => void;
  onClearAllLocalData: () => void;
}

export const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({
  onBackHome,
  onOpenCookieSettings,
  onClearAllLocalData,
}) => {
  const [cleared, setCleared] = useState(false);

  const handleClearData = () => {
    onClearAllLocalData();
    setCleared(true);
  };

  return (
    <main className="privacy-page">
      <div className="plans-top-bar">
        <button type="button" className="plans-back-btn" onClick={onBackHome}>
          <ArrowLeft size={16} />
          <span>Voltar ao planejamento</span>
        </button>

        <button type="button" className="plans-back-btn" onClick={onOpenCookieSettings}>
          <Cookie size={15} />
          <span>Configurar cookies</span>
        </button>
      </div>

      <header className="privacy-hero">
        <span className="plans-kicker">
          <ShieldCheck size={13} />
          LGPD · Transparência e Privacidade
        </span>
        <h1 className="plans-heading">Política de Privacidade da ViaIA Brasil</h1>
        <p className="plans-sub">
          Construímos a ViaIA com privacidade desde a concepção e minimização de dados, em
          conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).
        </p>
        <span className="privacy-updated">Última atualização: Novembro de 2026 · Grupo 03</span>
      </header>

      <div className="privacy-sections">
        <section className="privacy-card">
          <div className="privacy-card-head">
            <Database size={18} />
            <h2>1. Quais dados tratamos (Minimização)</h2>
          </div>
          <p>
            Coletamos apenas o mínimo necessário para montar seu planejamento de viagem nacional:
            cidades de origem/destino no Brasil, período desejado, número de passageiros e, caso
            você opte por criar uma conta, seu nome e endereço de e-mail.
          </p>
          <p>
            Você pode planejar viagens livremente sem precisar informar CPF, documento ou cartão de
            crédito na ViaIA.
          </p>
        </section>

        <section className="privacy-card">
          <div className="privacy-card-head">
            <Cookie size={18} />
            <h2>2. Cookies e armazenamento local</h2>
          </div>
          <p>
            Utilizamos um cookie próprio de consentimento (<code>viaia_consent</code> com atributo{' '}
            <code>SameSite=Lax</code>) e armazenamento local do navegador para lembrar sua escolha
            de tema (claro/escuro), preferências de cookies e sessão da conta.
          </p>
          <p>
            Você pode alterar suas preferências ou manter apenas os cookies essenciais a qualquer
            momento clicando em <strong>Configurar cookies</strong> no topo desta página ou no
            rodapé.
          </p>
        </section>

        <section className="privacy-card">
          <div className="privacy-card-head">
            <Lock size={18} />
            <h2>3. Conta, Google e GitHub</h2>
          </div>
          <p>
            O login por e-mail/senha ou conexão de perfil com Google e GitHub mantém seus dados de
            sessão e plano escolhido localmente no seu navegador neste ambiente de demonstração, sem
            compartilhamento comercial com terceiros.
          </p>
        </section>

        <section className="privacy-card">
          <div className="privacy-card-head">
            <MapPin size={18} />
            <h2>4. Voos nacionais e sites parceiros</h2>
          </div>
          <p>
            A ViaIA atua exclusivamente para destinos e voos domésticos dentro do Brasil. Ao clicar
            para comprar uma passagem ou reservar hotel, você é redirecionado diretamente aos sites
            oficiais (como LATAM, GOL, Azul, Google Flights, Booking ou parceiros de busca), que
            possuem suas próprias políticas de privacidade.
          </p>
        </section>

        <section className="privacy-card">
          <div className="privacy-card-head">
            <ShieldCheck size={18} />
            <h2>5. Seus direitos como titular (LGPD)</h2>
          </div>
          <p>
            Você tem direito à confirmação, acesso, correção, revogação do consentimento e
            eliminação dos seus dados salvos. Para exercer esse direito instantaneamente neste
            dispositivo, use o controle abaixo:
          </p>

          <div className="privacy-actions-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleClearData}
            >
              <Trash2 size={14} />
              <span>Limpar todos os meus dados salvos</span>
            </button>

            {cleared && (
              <span className="privacy-cleared-note" role="status">
                <CheckCircle2 size={15} />
                Dados locais, conta e preferências de cookies removidos.
              </span>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
