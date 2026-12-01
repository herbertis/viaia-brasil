import React, { useId, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CreditCard,
  Crown,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { LightDismissDialog } from './LightDismissDialog';
import {
  PLAN_LABELS,
  type BillingCycle,
  type PlanId,
  type ViaIAUser,
} from '../services/accountService';
import { loadQuotaPolicy, type QuotaPolicy } from '../services/quotaService';

interface PlansPageProps {
  user: ViaIAUser | null;
  quotaPolicy?: QuotaPolicy;
  onBackHome: () => void;
  onRequestAuth: (pendingPlan?: { planId: PlanId; cycle: BillingCycle }) => void;
  onSelectPlan: (planId: PlanId, cycle: BillingCycle) => void;
}

interface PlanDefinition {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  badge?: string;
  highlighted?: boolean;
  ctaLabel: string;
  features: string[];
}

const PLANS: PlanDefinition[] = [
  {
    id: 'free',
    name: 'ViaIA Grátis',
    tagline: 'Para planejar viagens pontuais pelo Brasil com praticidade.',
    monthlyPrice: 0,
    annualMonthlyPrice: 0,
    ctaLabel: 'Começar grátis',
    features: [
      'Assistente conversacional para 74 cidades brasileiras',
      'Mapa interativo de rotas nacionais e clima ao vivo',
      'Links diretos oficiais para LATAM, GOL e Azul',
      'Estimativa de voo + hotel, restaurantes e passeios',
    ],
  },
  {
    id: 'plus',
    name: 'ViaIA Plus',
    tagline: 'Para economizar de verdade monitorando tarifas domésticas.',
    monthlyPrice: 19.9,
    annualMonthlyPrice: 15.9,
    badge: 'Mais popular',
    highlighted: true,
    ctaLabel: 'Assinar ViaIA Plus',
    features: [
      'Tudo do plano Grátis incluído',
      'Alertas automáticos quando o voo cair de preço',
      'Comparador avançado de assentos e bagagem nas cias BR',
      'Roteiros completos dia a dia ilimitados',
      'Prioridade nas buscas em tempo real sem anúncios',
    ],
  },
  {
    id: 'pro',
    name: 'ViaIA Pro & Família',
    tagline: 'Ideal para casais, famílias e grupos viajando juntos.',
    monthlyPrice: 39.9,
    annualMonthlyPrice: 31.9,
    badge: 'Até 6 viajantes',
    ctaLabel: 'Assinar ViaIA Pro',
    features: [
      'Tudo do plano ViaIA Plus incluído',
      'Planejamento conjunto para até 6 passageiros',
      'Monitoramento simultâneo de múltiplos destinos no Brasil',
      'Histórico de cotações e roteiros salvos na conta',
      'Exportação rápida do roteiro e suporte prioritário',
    ],
  },
];

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: value === 0 ? 0 : 2,
  });
}

export const PlansPage: React.FC<PlansPageProps> = ({
  user,
  quotaPolicy,
  onBackHome,
  onRequestAuth,
  onSelectPlan,
}) => {
  const effectivePolicy = quotaPolicy || loadQuotaPolicy();
  const checkoutTitleId = useId();
  const [cycle, setCycle] = useState<BillingCycle>(user?.billingCycle || 'annual');
  const [checkoutPlan, setCheckoutPlan] = useState<PlanDefinition | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'pix' | 'card'>('pix');
  const [confirmationText, setConfirmationText] = useState<string | null>(null);

  const handlePlanClick = (plan: PlanDefinition) => {
    if (!user) {
      onRequestAuth({ planId: plan.id, cycle });
      return;
    }
    if (plan.id === 'free') {
      onSelectPlan('free', cycle);
      setConfirmationText('Seu plano foi ajustado para ViaIA Grátis.');
      return;
    }
    setCheckoutPlan(plan);
  };

  const handleConfirmSubscription = () => {
    if (!checkoutPlan) return;
    onSelectPlan(checkoutPlan.id, cycle);
    setConfirmationText(
      `Assinatura ${checkoutPlan.name} (${cycle === 'annual' ? 'Anual' : 'Mensal'}) ativada na sua conta!`
    );
    setCheckoutPlan(null);
  };

  const activePrice = (plan: PlanDefinition) =>
    cycle === 'annual' ? plan.annualMonthlyPrice : plan.monthlyPrice;

  return (
    <main className="plans-page">
      <div className="plans-top-bar">
        <button type="button" className="plans-back-btn" onClick={onBackHome}>
          <ArrowLeft size={16} />
          <span>Voltar ao planejamento</span>
        </button>

        {user && (
          <span className="plans-active-pill">
            <Crown size={13} />
            Plano atual: <strong>{PLAN_LABELS[user.plan]}</strong>
          </span>
        )}
      </div>

      <section className="plans-hero">
        <span className="plans-kicker">
          <Sparkles size={13} />
          Assinatura ViaIA Brasil
        </span>
        <h1 className="plans-heading">Planos feitos para viajar mais pelo Brasil</h1>
        <p className="plans-sub">
          Escolha o plano ideal para receber alertas de tarifas domésticas, comparar assentos e
          montar roteiros completos sem complicação.
        </p>

        {/* Seletor Mensal / Anual */}
        <div className="plans-cycle-toggle" role="tablist" aria-label="Ciclo de cobrança">
          <button
            type="button"
            role="tab"
            aria-selected={cycle === 'monthly'}
            className={`plans-cycle-btn ${cycle === 'monthly' ? 'is-active' : ''}`}
            onClick={() => setCycle('monthly')}
          >
            Mensal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={cycle === 'annual'}
            className={`plans-cycle-btn ${cycle === 'annual' ? 'is-active' : ''}`}
            onClick={() => setCycle('annual')}
          >
            Anual
            <span className="plans-save-badge">-20%</span>
          </button>
        </div>
      </section>

      {confirmationText && (
        <div className="plans-confirmation-banner" role="status">
          <ShieldCheck size={17} />
          <span>{confirmationText}</span>
        </div>
      )}

      <section className="plans-grid" aria-label="Opções de planos ViaIA">
        {PLANS.map((plan) => {
          const isCurrent = user?.plan === plan.id && (plan.id === 'free' || user.billingCycle === cycle);
          const price = activePrice(plan);
          const annualTotal = plan.annualMonthlyPrice * 12;

          return (
            <article
              key={plan.id}
              className={`plan-card ${plan.highlighted ? 'is-highlighted' : ''} ${
                isCurrent ? 'is-current' : ''
              }`}
            >
              <div className="plan-card-head">
                <div className="plan-card-title-row">
                  <h2 className="plan-card-name">{plan.name}</h2>
                  {plan.badge && (
                    <span className={`plan-badge ${plan.highlighted ? 'is-popular' : ''}`}>
                      {plan.badge}
                    </span>
                  )}
                </div>
                <p className="plan-card-tagline">{plan.tagline}</p>
              </div>

              <div className="plan-price-block">
                <div className="plan-price-line">
                  <span className="plan-price-value">{formatBRL(price)}</span>
                  <span className="plan-price-period">/mês</span>
                </div>
                <div className="plan-price-note">
                  {plan.monthlyPrice === 0
                    ? 'Sem cartão de crédito'
                    : cycle === 'annual'
                      ? `Cobrado anualmente (${formatBRL(annualTotal)}/ano)`
                      : 'Cobrança mensal · Cancele quando quiser'}
                </div>
              </div>

              <ul className="plan-features">
                <li>
                  <Check size={15} className="plan-feature-check" />
                  <span>
                    <strong>
                      {effectivePolicy.rules[plan.id].dailyMessages} mensagens com IA/dia
                    </strong>{' '}
                    e{' '}
                    <strong>
                      {effectivePolicy.rules[plan.id].dailyFlightSearches} buscas ao vivo/dia
                    </strong>{' '}
                    (até {effectivePolicy.rules[plan.id].maxPassengers} passageiros)
                  </span>
                </li>
                {plan.features.map((feat) => (
                  <li key={feat}>
                    <Check size={15} className="plan-feature-check" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                className={`btn ${
                  plan.highlighted ? 'btn-primary' : 'btn-secondary'
                } plan-cta-btn`}
                disabled={isCurrent}
                onClick={() => handlePlanClick(plan)}
              >
                {isCurrent ? 'Plano ativo na sua conta' : plan.ctaLabel}
              </button>
            </article>
          );
        })}
      </section>

      <section className="plans-guarantees" aria-label="Garantias da assinatura">
        <div className="plan-guarantee-item">
          <ShieldCheck size={18} />
          <div>
            <strong>Cancelamento simples</strong>
            <p>Troque de plano ou cancele em 1 clique sem multas ou fidelidade.</p>
          </div>
        </div>
        <div className="plan-guarantee-item">
          <MapPin size={18} />
          <div>
            <strong>100% focado no Brasil</strong>
            <p>Cobertura dedicada a rotas nacionais LATAM, GOL e Azul em reais (BRL).</p>
          </div>
        </div>
        <div className="plan-guarantee-item">
          <Users size={18} />
          <div>
            <strong>Compra direta na companhia</strong>
            <p>Você sempre finaliza sua passagem no site oficial da companhia aérea.</p>
          </div>
        </div>
      </section>

      {/* Modal de Confirmação da Assinatura */}
      <LightDismissDialog
        open={Boolean(checkoutPlan)}
        onClose={() => setCheckoutPlan(null)}
        titleId={checkoutTitleId}
        title={checkoutPlan ? `Confirmar ${checkoutPlan.name}` : 'Confirmar assinatura'}
        subtitle="Revise os detalhes do seu plano antes de ativar."
      >
        {checkoutPlan && (
          <div className="checkout-modal-body">
            <div className="checkout-summary-box">
              <div>
                <div className="checkout-summary-name">{checkoutPlan.name}</div>
                <div className="checkout-summary-cycle">
                  {cycle === 'annual' ? 'Cobrança anual (20% off)' : 'Cobrança mensal'}
                </div>
              </div>
              <div className="checkout-summary-price">
                <strong>{formatBRL(activePrice(checkoutPlan))}</strong>
                <span>/mês</span>
              </div>
            </div>

            <div className="checkout-method-group">
              <span className="auth-label">Forma de pagamento</span>
              <div className="checkout-method-options">
                <button
                  type="button"
                  className={`checkout-method-btn ${paymentMethod === 'pix' ? 'is-selected' : ''}`}
                  onClick={() => setPaymentMethod('pix')}
                >
                  <QrCode size={16} />
                  <span>PIX (Ativação imediata)</span>
                </button>
                <button
                  type="button"
                  className={`checkout-method-btn ${paymentMethod === 'card' ? 'is-selected' : ''}`}
                  onClick={() => setPaymentMethod('card')}
                >
                  <CreditCard size={16} />
                  <span>Cartão de crédito</span>
                </button>
              </div>
            </div>

            <p className="checkout-demo-note">
              Ambiente demonstrativo do projeto ViaIA — nenhuma cobrança real será processada ao
              ativar o plano.
            </p>

            <button
              type="button"
              className="btn btn-primary auth-submit-btn"
              onClick={handleConfirmSubscription}
            >
              Ativar {checkoutPlan.name} agora
            </button>
          </div>
        )}
      </LightDismissDialog>
    </main>
  );
};
