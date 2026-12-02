import React, { useCallback, useEffect, useId, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  Gauge,
  Globe,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  MonitorSmartphone,
  Plane,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  fetchAdminIpDevices,
  runAdminIpActionApi,
  saveAdminGlobalPolicyApi,
  type AdminIpActionType,
  type AdminIpListResponse,
} from '../services/apiClient';
import {
  adminCreateSubscriber,
  adminDeleteSubscriber,
  adminToggleAccountStatus,
  adminUpdateAccountPlan,
  getInitials,
  listRegisteredAccounts,
  PLAN_LABELS,
  type AuthProvider,
  type PlanId,
  type RegisteredAccount,
  type ViaIAUser,
} from '../services/accountService';
import {
  formatCountdownClock,
  getAllTodayUsageMap,
  getUsageForAccount,
  GUEST_USAGE_KEY,
  loadQuotaPolicy,
  resetAccountUsage,
  resetDefaultQuotaPolicy,
  saveQuotaPolicy,
  simulateAccountAtLimit,
  type QuotaPolicy,
} from '../services/quotaService';

interface AdminPanelPageProps {
  currentUser: ViaIAUser | null;
  onBackHome: () => void;
  onNavigatePlans: () => void;
  onSyncUser: (updatedUser: ViaIAUser | null) => void;
  onPolicyChanged: (policy: QuotaPolicy) => void;
  onUsageChanged: () => void;
}

const PROVIDER_LABELS: Record<AuthProvider, string> = {
  email: 'E-mail',
  google: 'Google',
  github: 'GitHub',
};

const ADMIN_SESSION_KEY = 'viaia_corporate_admin_session_v1';
const ALLOWED_ADMIN_EMAILS = new Set(['admin@viaia.com.br', 'grupo03@viaia.com.br']);
const ADMIN_PASS_HASH = '1e1efea5'; // FNV-1a hash de ViaIA@Grupo03

function hashSecret(raw: string): string {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function loadAdminSession(): string | null {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY);
  } catch {
    return null;
  }
}

export const AdminPanelPage: React.FC<AdminPanelPageProps> = ({
  currentUser,
  onBackHome,
  onNavigatePlans,
  onSyncUser,
  onPolicyChanged,
  onUsageChanged,
}) => {
  const captionId = useId();
  const [adminEmailSession, setAdminEmailSession] = useState<string | null>(() =>
    loadAdminSession()
  );
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [accounts, setAccounts] = useState<RegisteredAccount[]>(() =>
    listRegisteredAccounts()
  );
  const [policy, setPolicy] = useState<QuotaPolicy>(() => loadQuotaPolicy());
  const [usageVersion, setUsageVersion] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | PlanId>('all');

  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newProvider, setNewProvider] = useState<AuthProvider>('email');
  const [newPlan, setNewPlan] = useState<PlanId>('free');

  const [toast, setToast] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Controle Remoto Global por IP (Cloudflare KV)
  const [ipData, setIpData] = useState<AdminIpListResponse | null>(null);
  const [loadingIps, setLoadingIps] = useState(false);
  const [busyIpAction, setBusyIpAction] = useState<string | null>(null);
  const [ipSearchQuery, setIpSearchQuery] = useState('');
  const [ipFilter, setIpFilter] = useState<'all' | 'guest_free' | 'at_limit' | 'blocked' | 'vip'>(
    'all'
  );

  const loadRemoteIpDevices = useCallback(async () => {
    setLoadingIps(true);
    try {
      const data = await fetchAdminIpDevices();
      if (data) {
        setIpData(data);
        setPolicy(data.policy);
      }
    } finally {
      setLoadingIps(false);
    }
  }, []);

  useEffect(() => {
    if (!adminEmailSession) return;
    let cancelled = false;
    fetchAdminIpDevices().then((data) => {
      if (!cancelled && data) {
        setIpData(data);
        setPolicy(data.policy);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [adminEmailSession]);

  const handleCorporateLogin = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoginError(null);
    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!ALLOWED_ADMIN_EMAILS.has(cleanEmail) || hashSecret(loginPassword) !== ADMIN_PASS_HASH) {
      setLoginError(
        'Credenciais corporativas inválidas. Acesso restrito à equipe interna da ViaIA.'
      );
      return;
    }
    try {
      sessionStorage.setItem(ADMIN_SESSION_KEY, cleanEmail);
    } catch {
      // ignore
    }
    setAdminEmailSession(cleanEmail);
    setLoginPassword('');
  };

  const handleCorporateLogout = () => {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
    setAdminEmailSession(null);
  };

  if (!adminEmailSession) {
    return (
      <main className="admin-gate-page">
        <div className="admin-gate-card">
          <div className="admin-gate-icon" aria-hidden="true">
            <Lock size={22} />
          </div>
          <span className="plans-kicker">
            <ShieldCheck size={13} />
            Área Restrita · Equipe ViaIA
          </span>
          <h1 className="admin-gate-title">Painel Administrativo</h1>
          <p className="admin-gate-sub">
            Acesso exclusivo para colaboradores autorizados da ViaIA Brasil (Grupo 03) gerenciarem
            assinaturas e cotas das APIs.
          </p>

          {loginError && (
            <div className="auth-feedback is-error" role="alert">
              <AlertCircle size={15} />
              <span>{loginError}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleCorporateLogin}>
            <div className="auth-field">
              <label htmlFor="viaia-admin-email" className="auth-label">
                E-mail corporativo
              </label>
              <input
                id="viaia-admin-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                className="auth-input"
                placeholder="admin@viaia.com.br"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="viaia-admin-password" className="auth-label">
                Chave de acesso
              </label>
              <div className="auth-password-wrap">
                <input
                  id="viaia-admin-password"
                  name="password"
                  type={showLoginPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  className="auth-input has-toggle"
                  placeholder="Digite a senha corporativa"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={showLoginPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showLoginPassword}
                >
                  {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary auth-submit-btn">
              Entrar no Painel Admin
            </button>
          </form>

          <button type="button" className="auth-back-btn" onClick={onBackHome}>
            <ArrowLeft size={14} />
            <span>Voltar para a ViaIA</span>
          </button>
        </div>
      </main>
    );
  }

  const notify = (msg: string) => {
    setToast(msg);
    setUsageVersion((v) => v + 1);
  };

  const refreshAccounts = () => {
    setAccounts(listRegisteredAccounts());
    setUsageVersion((v) => v + 1);
  };

  // Inclui a sessão atual de visitante (quando não logado) para controle/teste imediato do limite Free
  const usageMap = getAllTodayUsageMap();
  void usageVersion;

  const guestUsage = getUsageForAccount(GUEST_USAGE_KEY);
  const totalMessagesToday = Object.values(usageMap).reduce(
    (sum, u) => sum + u.messagesUsed,
    0
  );
  const totalFlightsToday = Object.values(usageMap).reduce(
    (sum, u) => sum + u.flightSearchesUsed,
    0
  );

  const blockedOrLimitedCount =
    accounts.filter((acc) => {
      const u = getUsageForAccount(acc.email);
      const r = policy.rules[acc.plan];
      return (
        acc.status === 'blocked' ||
        u.messagesUsed >= r.dailyMessages ||
        u.flightSearchesUsed >= r.dailyFlightSearches
      );
    }).length +
    (!currentUser &&
    (guestUsage.messagesUsed >= policy.rules.free.dailyMessages ||
      guestUsage.flightSearchesUsed >= policy.rules.free.dailyFlightSearches)
      ? 1
      : 0);

  const filteredAccounts = accounts.filter((acc) => {
    if (planFilter !== 'all' && acc.plan !== planFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      acc.name.toLowerCase().includes(q) ||
      acc.email.toLowerCase().includes(q) ||
      PROVIDER_LABELS[acc.provider].toLowerCase().includes(q)
    );
  });

  const handlePlanChange = (email: string, nextPlan: PlanId) => {
    const synced = adminUpdateAccountPlan(email, nextPlan);
    onSyncUser(synced);
    refreshAccounts();
    notify(`Plano de ${email} atualizado para ${PLAN_LABELS[nextPlan]}.`);
  };

  const handleToggleBlock = (email: string) => {
    const synced = adminToggleAccountStatus(email);
    onSyncUser(synced);
    refreshAccounts();
    notify(`Status de acesso de ${email} atualizado.`);
  };

  const handleResetQuota = (accountKey: string, label: string) => {
    resetAccountUsage(accountKey);
    onUsageChanged();
    notify(`Cota diária de ${label} zerada.`);
  };

  const handleSimulateLimit = (accountKey: string, plan: PlanId, label: string) => {
    simulateAccountAtLimit(accountKey, plan);
    onUsageChanged();
    notify(
      `Limite diário simulado para ${label} (${PLAN_LABELS[plan]}). Volte ao chat para ver o bloqueio ativo.`
    );
  };

  const handleDeleteAccount = (email: string) => {
    const synced = adminDeleteSubscriber(email);
    onSyncUser(synced);
    refreshAccounts();
    notify(`Cadastro ${email} removido.`);
  };

  const handleAddSubscriber = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const res = adminCreateSubscriber({
      name: newName,
      email: newEmail,
      provider: newProvider,
      plan: newPlan,
    });
    if (res.error) {
      setFormError(res.error);
      return;
    }
    setNewName('');
    setNewEmail('');
    setNewProvider('email');
    setNewPlan('free');
    setShowAddForm(false);
    refreshAccounts();
    notify(`Cadastrado ${res.account?.name} (${PLAN_LABELS[newPlan]}) adicionado.`);
  };

  const updateRuleField = (
    plan: PlanId,
    field: 'dailyMessages' | 'dailyFlightSearches' | 'maxPassengers',
    rawVal: string
  ) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num)) return;
    setPolicy((prev) => ({
      ...prev,
      rules: {
        ...prev.rules,
        [plan]: {
          ...prev.rules[plan],
          [field]: num,
        },
      },
    }));
  };

  const handleRemoteIpAction = async (ip: string | undefined, action: AdminIpActionType) => {
    const busyKey = `${ip || 'ALL'}:${action}`;
    setBusyIpAction(busyKey);
    try {
      const res = await runAdminIpActionApi({ ip, action });
      if (res) {
        setIpData(res);
        setPolicy(res.policy);
        onUsageChanged();
        notify(res.message || 'Ação remota aplicada com sucesso.');
      } else {
        notify('Não foi possível comunicar com o servidor de cotas agora.');
      }
    } finally {
      setBusyIpAction(null);
    }
  };

  const handleSavePolicy = async () => {
    const saved = saveQuotaPolicy(policy);
    setPolicy(saved);
    onPolicyChanged(saved);
    const remoteSaved = await saveAdminGlobalPolicyApi(saved);
    if (remoteSaved) {
      setPolicy(remoteSaved);
      onPolicyChanged(remoteSaved);
      void loadRemoteIpDevices();
      notify('Regras globais de limites salvas no Cloudflare KV para todos os dispositivos/IPs.');
    } else {
      notify('Regras de limites salvas localmente.');
    }
  };

  const handleResetPolicy = async () => {
    const restored = resetDefaultQuotaPolicy();
    setPolicy(restored);
    onPolicyChanged(restored);
    await saveAdminGlobalPolicyApi(restored);
    void loadRemoteIpDevices();
    notify('Limites padrão restaurados globalmente.');
  };

  const filteredIpDevices = (ipData?.devices || []).filter((dev) => {
    const rule = policy.rules[dev.plan] || policy.rules.free;
    const isAtLimit =
      !dev.isBlocked &&
      !dev.isUnlimitedOverride &&
      (dev.messagesUsed >= rule.dailyMessages || dev.flightSearchesUsed >= rule.dailyFlightSearches);

    if (ipFilter === 'guest_free' && dev.userEmail) return false;
    if (ipFilter === 'at_limit' && !isAtLimit) return false;
    if (ipFilter === 'blocked' && !dev.isBlocked) return false;
    if (ipFilter === 'vip' && !dev.isUnlimitedOverride) return false;

    if (!ipSearchQuery.trim()) return true;
    const q = ipSearchQuery.toLowerCase();
    return (
      dev.ip.toLowerCase().includes(q) ||
      dev.deviceLabel.toLowerCase().includes(q) ||
      dev.locationLabel.toLowerCase().includes(q) ||
      (dev.userEmail || '').toLowerCase().includes(q) ||
      (dev.userName || '').toLowerCase().includes(q)
    );
  });

  const formatLastSeenPt = (iso: string): string => {
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const planCounts = {
    free: accounts.filter((a) => a.plan === 'free').length,
    plus: accounts.filter((a) => a.plan === 'plus').length,
    pro: accounts.filter((a) => a.plan === 'pro').length,
  };

  return (
    <main className="admin-page">
      <div className="plans-top-bar">
        <button type="button" className="plans-back-btn" onClick={onBackHome}>
          <ArrowLeft size={16} />
          <span>Voltar à ViaIA</span>
        </button>

        <div className="admin-top-actions">
          <span className="plans-active-pill">
            <ShieldCheck size={13} />
            <span>{adminEmailSession}</span>
          </span>
          <button type="button" className="plans-back-btn" onClick={onNavigatePlans}>
            <Crown size={15} />
            <span>Planos</span>
          </button>
          <button
            type="button"
            className="plans-back-btn"
            onClick={handleCorporateLogout}
            title="Encerrar sessão corporativa"
          >
            <LogOut size={14} />
            <span>Sair do Painel</span>
          </button>
        </div>
      </div>

      <header className="admin-hero">
        <span className="plans-kicker">
          <SlidersHorizontal size={13} />
          Administração ViaIA · Controle de Assinaturas e Cotas
        </span>
        <h1 className="plans-heading">Painel Admin de Planos & Limites</h1>
        <p className="plans-sub">
          Gerencie as assinaturas dos usuários cadastrados e configure limites diários para proteger
          nossas IAs e APIs gratuitas no modelo freemium (igual ChatGPT e Gemini).
        </p>
      </header>

      {toast && (
        <div className="plans-confirmation-banner" role="status">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {/* KPIs Executivos (Globais via Cloudflare KV + Contas Locais) */}
      <section className="admin-kpi-grid" aria-label="Resumo da operação">
        <article className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span>Dispositivos / IPs</span>
            <Globe size={16} />
          </div>
          <strong className="admin-kpi-value">{ipData ? ipData.stats.totalDevices : accounts.length}</strong>
          <span className="admin-kpi-sub">
            {ipData
              ? `${ipData.stats.guestFreeDevices} Grátis sem login · ${ipData.stats.loggedDevices} logados`
              : `${planCounts.free} Grátis · ${planCounts.plus} Plus · ${planCounts.pro} Pro`}
          </span>
        </article>

        <article className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span>Mensagens IA hoje</span>
            <MessageSquare size={16} />
          </div>
          <strong className="admin-kpi-value">
            {ipData ? ipData.stats.totalMessagesToday : totalMessagesToday}
          </strong>
          <span className="admin-kpi-sub">
            Cota Grátis: {policy.rules.free.dailyMessages} msgs/dia por IP
          </span>
        </article>

        <article className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span>Buscas ao vivo hoje</span>
            <Plane size={16} />
          </div>
          <strong className="admin-kpi-value">
            {ipData ? ipData.stats.totalFlightsToday : totalFlightsToday}
          </strong>
          <span className="admin-kpi-sub">
            Proteção APIs ({policy.rules.free.dailyFlightSearches}/dia Free por IP)
          </span>
        </article>

        <article className="admin-kpi-card">
          <div className="admin-kpi-head">
            <span>No limite / Bloqueados</span>
            <ShieldAlert size={16} />
          </div>
          <strong className="admin-kpi-value">
            {ipData
              ? ipData.stats.atLimitCount + ipData.stats.blockedCount
              : blockedOrLimitedCount}
          </strong>
          <span className="admin-kpi-sub">
            Bloqueio automático Free: {policy.enforceFreeBlock ? 'Ativo' : 'Desativado'}
          </span>
        </article>
      </section>

      {/* SEÇÃO 0: CONTROLE REMOTO GLOBAL DE TODOS OS DISPOSITIVOS POR IP (CLOUDFLARE KV) */}
      <section className="admin-panel-card" aria-label="Controle remoto de dispositivos por IP">
        <div className="admin-section-head">
          <div>
            <div className="admin-ip-title-row">
              <h2>Dispositivos &amp; Visitantes por IP (Controle Remoto)</h2>
              <span className="drawer-plan-pill is-paid">
                <Globe size={11} />
                {ipData?.storageMode === 'cloudflare_kv' ? 'Cloudflare KV · Global' : 'Servidor Local'}
              </span>
            </div>
            <p>
              Acompanhe todos os celulares e computadores que acessaram a ViaIA (especialmente o
              perfil <strong>Grátis sem login</strong>) e zere a cota, libere VIP ou bloqueie
              qualquer IP remotamente — sem precisar abrir o painel naquele aparelho.
            </p>
          </div>
          <div className="admin-ip-head-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void loadRemoteIpDevices()}
              disabled={loadingIps}
            >
              <RefreshCw size={14} className={loadingIps ? 'spin-icon' : ''} />
              <span>{loadingIps ? 'Atualizando...' : 'Atualizar'}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void handleRemoteIpAction(undefined, 'reset_all')}
              disabled={busyIpAction !== null || !ipData || ipData.devices.length === 0}
            >
              <RotateCcw size={14} />
              <span>Zerar todos os IPs</span>
            </button>
          </div>
        </div>

        <div className="admin-toolbar">
          <div className="admin-search-wrap">
            <Search size={15} />
            <input
              type="search"
              className="admin-search-input"
              aria-label="Buscar dispositivo por IP, cidade ou aparelho"
              placeholder="Buscar por número de IP, cidade, iPhone, Android ou e-mail..."
              value={ipSearchQuery}
              onChange={(e) => setIpSearchQuery(e.target.value)}
            />
          </div>

          <div className="admin-filter-pills" role="group" aria-label="Filtrar dispositivos por IP">
            {(
              [
                ['all', 'Todos'],
                ['guest_free', 'Grátis sem login'],
                ['at_limit', 'No limite'],
                ['blocked', 'Bloqueados'],
                ['vip', 'VIP'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`admin-filter-pill ${ipFilter === key ? 'is-active' : ''}`}
                onClick={() => setIpFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <caption className="visually-hidden">
              Dispositivos e visitantes rastreados por endereço IP na ViaIA
            </caption>
            <thead>
              <tr>
                <th scope="col">Endereço IP &amp; Dispositivo</th>
                <th scope="col">Perfil</th>
                <th scope="col">Consumo Hoje</th>
                <th scope="col">Status</th>
                <th scope="col">Controle Remoto</th>
              </tr>
            </thead>
            <tbody>
              {loadingIps && !ipData ? (
                <tr>
                  <td colSpan={5} className="admin-empty-row">
                    Carregando dispositivos conectados na Cloudflare...
                  </td>
                </tr>
              ) : filteredIpDevices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="admin-empty-row">
                    Nenhum dispositivo/IP encontrado para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                filteredIpDevices.map((dev) => {
                  const rule = policy.rules[dev.plan] || policy.rules.free;
                  const msgRatio = Math.min(100, Math.round((dev.messagesUsed / rule.dailyMessages) * 100));
                  const isAtLimit =
                    !dev.isBlocked &&
                    !dev.isUnlimitedOverride &&
                    (dev.messagesUsed >= rule.dailyMessages ||
                      dev.flightSearchesUsed >= rule.dailyFlightSearches);
                  const isCurrentDevice = ipData?.currentIp === dev.ip;

                  return (
                    <tr
                      key={dev.ip}
                      className={dev.isBlocked ? 'is-blocked-row' : isCurrentDevice ? 'is-guest-row' : ''}
                    >
                      <td>
                        <div className="admin-ip-cell">
                          <div className="admin-ip-addr-row">
                            <code className="admin-ip-code">{dev.ip}</code>
                            {isCurrentDevice && (
                              <span className="admin-current-tag">Este aparelho</span>
                            )}
                          </div>
                          <div className="admin-ip-meta-line">
                            <span>
                              <MonitorSmartphone size={11} /> {dev.deviceLabel}
                            </span>
                            <span>
                              <MapPin size={11} /> {dev.locationLabel}
                            </span>
                          </div>
                          <div className="admin-user-email">
                            Último acesso: {formatLastSeenPt(dev.lastSeenAt)} · {dev.totalVisits}{' '}
                            {dev.totalVisits === 1 ? 'visita' : 'visitas'}
                          </div>
                        </div>
                      </td>

                      <td>
                        {dev.userEmail ? (
                          <div>
                            <div className="admin-user-name">{dev.userName || dev.userEmail}</div>
                            <div className="admin-user-email">{dev.userEmail}</div>
                            <span className={`drawer-plan-pill ${dev.plan !== 'free' ? 'is-paid' : ''}`}>
                              <Crown size={10} /> {PLAN_LABELS[dev.plan]}
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="drawer-plan-pill">Grátis (Visitante)</span>
                            <div className="admin-user-email">Sem login · Controle por IP</div>
                          </div>
                        )}
                      </td>

                      <td>
                        <div className="admin-usage-cell">
                          <div className="admin-usage-nums">
                            <span>
                              {dev.messagesUsed}/{dev.isUnlimitedOverride ? '∞' : rule.dailyMessages}{' '}
                              msgs
                            </span>
                            <span>·</span>
                            <span>
                              {dev.flightSearchesUsed}/
                              {dev.isUnlimitedOverride ? '∞' : rule.dailyFlightSearches} voos
                            </span>
                          </div>
                          <div className="admin-usage-bar" aria-hidden="true">
                            <span
                              className={`admin-usage-fill ${isAtLimit ? 'is-full' : ''}`}
                              style={{ width: `${dev.isUnlimitedOverride ? 15 : msgRatio}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td>
                        {dev.isBlocked ? (
                          <span className="admin-status-badge is-blocked">Bloqueado</span>
                        ) : dev.isUnlimitedOverride ? (
                          <span className="admin-status-badge is-ok">VIP sem limite</span>
                        ) : isAtLimit ? (
                          <div className="admin-limit-status-wrap">
                            <span className="admin-status-badge is-limit">Trava 24h</span>
                            {dev.resetAt && (
                              <span className="admin-timer-sub">
                                Libera em {formatCountdownClock(dev.resetAt).compact}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="admin-status-badge is-ok">Ativo</span>
                        )}
                      </td>

                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="admin-action-btn"
                            title="Zerar cota deste IP remotamente"
                            disabled={busyIpAction !== null}
                            onClick={() => void handleRemoteIpAction(dev.ip, 'reset')}
                          >
                            <RotateCcw size={13} />
                            <span>Zerar</span>
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn"
                            title="Simular limite atingido neste IP"
                            disabled={busyIpAction !== null}
                            onClick={() => void handleRemoteIpAction(dev.ip, 'simulate_limit')}
                          >
                            <Zap size={13} />
                            <span>Limite</span>
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn"
                            title={
                              dev.isUnlimitedOverride
                                ? 'Remover liberação VIP'
                                : 'Liberar sem limite diário (VIP)'
                            }
                            disabled={busyIpAction !== null}
                            onClick={() => void handleRemoteIpAction(dev.ip, 'toggle_vip')}
                          >
                            <Sparkles size={13} />
                            <span>{dev.isUnlimitedOverride ? 'Tirar VIP' : 'VIP'}</span>
                          </button>
                          <button
                            type="button"
                            className={`admin-action-btn ${dev.isBlocked ? '' : 'is-warn'}`}
                            title={dev.isBlocked ? 'Desbloquear IP' : 'Bloquear IP globalmente'}
                            disabled={busyIpAction !== null}
                            onClick={() =>
                              void handleRemoteIpAction(dev.ip, dev.isBlocked ? 'unblock' : 'block')
                            }
                          >
                            <Ban size={13} />
                            <span>{dev.isBlocked ? 'Liberar' : 'Bloquear'}</span>
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn is-danger"
                            aria-label={`Remover IP ${dev.ip}`}
                            title="Remover IP da lista"
                            disabled={busyIpAction !== null}
                            onClick={() => void handleRemoteIpAction(dev.ip, 'remove')}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SEÇÃO 1: CONTROLE DE ASSINATURAS DOS CADASTRADOS */}
      <section className="admin-panel-card" aria-label="Controle de assinaturas cadastradas">
        <div className="admin-section-head">
          <div>
            <h2>Assinaturas cadastradas</h2>
            <p>
              Altere planos em tempo real, bloqueie contas manualmente, zere cotas ou simule o
              limite do plano Grátis para testar o alerta de upgrade.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setFormError(null);
            }}
          >
            <UserPlus size={15} />
            <span>{showAddForm ? 'Fechar cadastro' : 'Novo cadastrado'}</span>
          </button>
        </div>

        {showAddForm && (
          <form className="admin-add-form" onSubmit={handleAddSubscriber}>
            <div className="admin-add-grid">
              <div className="auth-field">
                <label htmlFor="adm-new-name" className="auth-label">
                  Nome
                </label>
                <input
                  id="adm-new-name"
                  type="text"
                  className="auth-input"
                  placeholder="Ex: Maria Oliveira"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>

              <div className="auth-field">
                <label htmlFor="adm-new-email" className="auth-label">
                  E-mail
                </label>
                <input
                  id="adm-new-email"
                  type="email"
                  spellCheck={false}
                  className="auth-input"
                  placeholder="maria@exemplo.com"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
              </div>

              <div className="auth-field">
                <label htmlFor="adm-new-provider" className="auth-label">
                  Provedor
                </label>
                <select
                  id="adm-new-provider"
                  className="auth-input"
                  value={newProvider}
                  onChange={(e) => setNewProvider(e.target.value as AuthProvider)}
                >
                  <option value="email">E-mail</option>
                  <option value="google">Google</option>
                  <option value="github">GitHub</option>
                </select>
              </div>

              <div className="auth-field">
                <label htmlFor="adm-new-plan" className="auth-label">
                  Plano inicial
                </label>
                <select
                  id="adm-new-plan"
                  className="auth-input"
                  value={newPlan}
                  onChange={(e) => setNewPlan(e.target.value as PlanId)}
                >
                  <option value="free">Grátis</option>
                  <option value="plus">ViaIA Plus</option>
                  <option value="pro">ViaIA Pro</option>
                </select>
              </div>
            </div>

            {formError && <p className="admin-form-error">{formError}</p>}

            <div className="admin-add-actions">
              <button type="submit" className="btn btn-primary btn-sm">
                Cadastrar usuário
              </button>
            </div>
          </form>
        )}

        {/* Filtros */}
        <div className="admin-toolbar">
          <div className="admin-search-box">
            <Search size={15} />
            <input
              type="search"
              aria-label="Buscar usuário cadastrado"
              placeholder="Buscar por nome, e-mail ou provedor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="admin-filter-pills" role="group" aria-label="Filtrar por plano">
            {(['all', 'free', 'plus', 'pro'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                className={`admin-filter-pill ${planFilter === tier ? 'is-active' : ''}`}
                onClick={() => setPlanFilter(tier)}
              >
                {tier === 'all' ? 'Todos' : PLAN_LABELS[tier]}
              </button>
            ))}
          </div>
        </div>

        {/* Tabela Responsiva Semântica (responsive-table: sticky headers + @container stacked cards) */}
        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className="table-wrapper admin-table-wrapper"
        >
          <table className="admin-subscribers-table">
            <caption id={captionId} className="sr-only">
              Usuários cadastrados e controle de assinatura por plano na ViaIA
            </caption>
            <thead>
              <tr>
                <th scope="col">Usuário</th>
                <th scope="col">Plano</th>
                <th scope="col">Consumo hoje</th>
                <th scope="col">Status</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {/* Linha da sessão visitante ativa (quando ninguém está logado) */}
              {!currentUser && (planFilter === 'all' || planFilter === 'free') && (
                <tr>
                  <th scope="row">
                    <div className="admin-user-cell">
                      <span className="admin-avatar is-guest" aria-hidden="true">
                        VS
                      </span>
                      <div className="admin-user-info">
                        <strong>
                          Sessão Visitante Atual <span className="admin-you-tag">Neste navegador</span>
                        </strong>
                        <span>Sem login · Sujeito ao limite do plano Grátis</span>
                      </div>
                    </div>
                  </th>
                  <td>
                    <span className="drawer-plan-pill">Grátis (Visitante)</span>
                  </td>
                  <td>
                    <div className="admin-usage-cell">
                      <span>
                        {guestUsage.messagesUsed}/{policy.rules.free.dailyMessages} msgs ·{' '}
                        {guestUsage.flightSearchesUsed}/{policy.rules.free.dailyFlightSearches} voos
                      </span>
                      <div className="admin-usage-bar">
                        <span
                          className={
                            guestUsage.messagesUsed >= policy.rules.free.dailyMessages
                              ? 'is-full'
                              : ''
                          }
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (guestUsage.messagesUsed /
                                  Math.max(1, policy.rules.free.dailyMessages)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </td>
                  <td>
                    <span
                      className={`admin-status-badge ${
                        guestUsage.messagesUsed >= policy.rules.free.dailyMessages ||
                        guestUsage.flightSearchesUsed >= policy.rules.free.dailyFlightSearches
                          ? 'is-limited'
                          : 'is-active'
                      }`}
                    >
                      {guestUsage.messagesUsed >= policy.rules.free.dailyMessages ||
                      guestUsage.flightSearchesUsed >= policy.rules.free.dailyFlightSearches
                        ? 'No limite Free'
                        : 'Ativo'}
                    </span>
                  </td>
                  <td>
                    <div className="admin-row-actions">
                      <button
                        type="button"
                        className="admin-action-btn"
                        title="Simular atingimento do limite Free"
                        onClick={() =>
                          handleSimulateLimit(GUEST_USAGE_KEY, 'free', 'Visitante Atual')
                        }
                      >
                        <Zap size={13} />
                        <span>Simular limite</span>
                      </button>
                      <button
                        type="button"
                        className="admin-action-btn"
                        title="Zerar uso de hoje"
                        onClick={() => handleResetQuota(GUEST_USAGE_KEY, 'Visitante Atual')}
                      >
                        <RotateCcw size={13} />
                        <span>Zerar</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {filteredAccounts.length === 0 ? (
                <tr>
                  <th scope="row">Nenhum cadastrado encontrado</th>
                  <td colSpan={4} className="admin-empty-cell">
                    Crie uma conta pela tela de Login ou clique em &ldquo;Novo cadastrado&rdquo;
                    acima para testar o controle de assinaturas.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const usage = getUsageForAccount(acc.email);
                  const rule = policy.rules[acc.plan];
                  const pct = Math.min(
                    100,
                    Math.round((usage.messagesUsed / Math.max(1, rule.dailyMessages)) * 100)
                  );
                  const isAtLimit =
                    usage.messagesUsed >= rule.dailyMessages ||
                    usage.flightSearchesUsed >= rule.dailyFlightSearches;
                  const isCurrent =
                    currentUser?.email.toLowerCase() === acc.email.toLowerCase();

                  return (
                    <tr key={acc.id}>
                      <th scope="row">
                        <div className="admin-user-cell">
                          <span className="admin-avatar" aria-hidden="true">
                            {getInitials(acc.name)}
                          </span>
                          <div className="admin-user-info">
                            <strong>
                              {acc.name}
                              {isCurrent && <span className="admin-you-tag">Você</span>}
                            </strong>
                            <span>
                              {acc.email} · {PROVIDER_LABELS[acc.provider]}
                            </span>
                          </div>
                        </div>
                      </th>
                      <td>
                        <select
                          aria-label={`Plano de ${acc.name}`}
                          className="admin-plan-select"
                          value={acc.plan}
                          onChange={(e) =>
                            handlePlanChange(acc.email, e.target.value as PlanId)
                          }
                        >
                          <option value="free">Grátis</option>
                          <option value="plus">ViaIA Plus</option>
                          <option value="pro">ViaIA Pro</option>
                        </select>
                      </td>
                      <td>
                        <div className="admin-usage-cell">
                          <span>
                            {usage.messagesUsed}/{rule.dailyMessages} msgs ·{' '}
                            {usage.flightSearchesUsed}/{rule.dailyFlightSearches} voos
                          </span>
                          <div className="admin-usage-bar">
                            <span
                              className={isAtLimit ? 'is-full' : ''}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`admin-status-badge ${
                            acc.status === 'blocked'
                              ? 'is-blocked'
                              : isAtLimit
                                ? 'is-limited'
                                : 'is-active'
                          }`}
                        >
                          {acc.status === 'blocked'
                            ? 'Bloqueado'
                            : isAtLimit
                              ? 'No limite'
                              : 'Ativo'}
                        </span>
                      </td>
                      <td>
                        <div className="admin-row-actions">
                          <button
                            type="button"
                            className="admin-action-btn"
                            title="Simular limite atingido"
                            onClick={() =>
                              handleSimulateLimit(acc.email, acc.plan, acc.name)
                            }
                          >
                            <Zap size={13} />
                            <span>Simular</span>
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn"
                            title="Zerar consumo de hoje"
                            onClick={() => handleResetQuota(acc.email, acc.name)}
                          >
                            <RotateCcw size={13} />
                            <span>Zerar</span>
                          </button>
                          <button
                            type="button"
                            className={`admin-action-btn ${
                              acc.status === 'blocked' ? 'is-restore' : 'is-danger'
                            }`}
                            title={
                              acc.status === 'blocked' ? 'Desbloquear conta' : 'Bloquear conta'
                            }
                            onClick={() => handleToggleBlock(acc.email)}
                          >
                            <Ban size={13} />
                            <span>{acc.status === 'blocked' ? 'Liberar' : 'Bloquear'}</span>
                          </button>
                          <button
                            type="button"
                            className="admin-action-btn is-danger"
                            aria-label={`Remover ${acc.name}`}
                            title="Remover cadastro"
                            onClick={() => handleDeleteAccount(acc.email)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SEÇÃO 2: REGRAS DE LIMITES (APIs e IAs GRATUITAS — MODELO CHATGPT / GEMINI) */}
      <section className="admin-panel-card" aria-label="Regras de limites por plano">
        <div className="admin-section-head">
          <div>
            <h2>Regras de limites (APIs e IAs gratuitas)</h2>
            <p>
              Como operamos sobre cotas gratuitas (Gemini, Groq, SerpApi e SearchApi), defina abaixo
              os tetos diários por perfil de plano — bloqueando o plano Grátis quando atingir o
              limite e convidando o usuário ao upgrade.
            </p>
          </div>
          <Gauge size={20} className="admin-head-icon" />
        </div>

        <label className="admin-enforce-toggle">
          <input
            type="checkbox"
            checked={policy.enforceFreeBlock}
            onChange={(e) =>
              setPolicy((prev) => ({ ...prev, enforceFreeBlock: e.target.checked }))
            }
          />
          <span>
            <strong>Bloquear envio automaticamente ao atingir o limite do plano Grátis</strong>
            <small>
              Quando ativado, o chat trava novas mensagens e buscas ao vivo ao zerar a cota Free e
              exibe o alerta de upgrade para ViaIA Plus ou Pro.
            </small>
          </span>
        </label>

        <div className="admin-rules-grid">
          {(['free', 'plus', 'pro'] as const).map((tier) => {
            const rule = policy.rules[tier];
            return (
              <div
                key={tier}
                className={`admin-rule-card ${tier === 'plus' ? 'is-highlighted' : ''}`}
              >
                <div className="admin-rule-head">
                  <strong>{PLAN_LABELS[tier]}</strong>
                  <span className="drawer-provider-pill">
                    {tier === 'free'
                      ? 'R$ 0/mês'
                      : tier === 'plus'
                        ? 'R$ 19,90/mês'
                        : 'R$ 39,90/mês'}
                  </span>
                </div>
                <p className="admin-rule-note">{rule.tierNote}</p>

                <div className="admin-rule-fields">
                  <div className="auth-field">
                    <label htmlFor={`rule-${tier}-msgs`} className="auth-label">
                      Mensagens IA / dia
                    </label>
                    <input
                      id={`rule-${tier}-msgs`}
                      type="number"
                      min={1}
                      max={5000}
                      className="auth-input"
                      value={rule.dailyMessages}
                      onChange={(e) => updateRuleField(tier, 'dailyMessages', e.target.value)}
                    />
                  </div>

                  <div className="auth-field">
                    <label htmlFor={`rule-${tier}-flights`} className="auth-label">
                      Buscas voos ao vivo / dia
                    </label>
                    <input
                      id={`rule-${tier}-flights`}
                      type="number"
                      min={1}
                      max={1000}
                      className="auth-input"
                      value={rule.dailyFlightSearches}
                      onChange={(e) =>
                        updateRuleField(tier, 'dailyFlightSearches', e.target.value)
                      }
                    />
                  </div>

                  <div className="auth-field">
                    <label htmlFor={`rule-${tier}-pax`} className="auth-label">
                      Máx. passageiros
                    </label>
                    <input
                      id={`rule-${tier}-pax`}
                      type="number"
                      min={1}
                      max={12}
                      className="auth-input"
                      value={rule.maxPassengers}
                      onChange={(e) => updateRuleField(tier, 'maxPassengers', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="admin-rules-footer">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleResetPolicy}
          >
            <RotateCcw size={14} />
            <span>Restaurar padrão</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSavePolicy}>
            <CheckCircle2 size={14} />
            <span>Salvar regras de limites</span>
          </button>
        </div>
      </section>
    </main>
  );
};
