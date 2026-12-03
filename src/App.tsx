import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clock,
  Crown,
  Lock,
  MapPin,
  Menu,
  Mic,
  MicOff,
  Plane,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  detectVisualDestinations,
  getDestinationVisual,
} from './data/destinationVisuals';
import type {
  AlertRecord,
  ChatMessage,
  FlightOpportunity,
  PurchaseOutcome,
  TravelCriteria,
} from './types/viaia';
import {
  createInitialCriteria,
  detectInternationalTravelIntent,
  detectSimpleGreeting,
  detectThreeSuggestionsFastPath,
  isSameMetro,
  processUserMessage,
} from './services/aiAgent';
import {
  consumeServerQuota,
  fetchDestinationBundle,
  fetchServerQuotaStatus,
  searchRealBrazilianFlights,
  sendChatToOrchestrator,
  type ServerIpQuotaSnapshot,
} from './services/apiClient';
import {
  recordTelemetryEvent,
  registerUserReceivedOpportunities,
} from './services/telemetryService';
import {
  clearUser,
  loadSavedUser,
  PLAN_LABELS,
  saveUser,
  type BillingCycle,
  type PlanId,
  type ViaIAUser,
} from './services/accountService';
import {
  checkAccountQuota,
  clearAllUsageRecords,
  formatCountdownClock,
  GUEST_USAGE_KEY,
  incrementAccountUsage,
  loadQuotaPolicy,
  type QuotaCheckResult,
  type QuotaPolicy,
} from './services/quotaService';
import { InlineFlightList } from './components/InlineFlightList';
import { LiveFlightSearchCard } from './components/LiveFlightSearchCard';
import { LiveRouteMap } from './components/LiveRouteMap';
import { PriceBenefitChart } from './components/PriceBenefitChart';
import { DestinationExperienceCard } from './components/DestinationExperienceCard';
import { ViaIALogo } from './components/ViaIALogo';
import { ViaIAThinkingIndicator } from './components/ViaIAThinkingIndicator';
import { OfferDetailsModal } from './components/OfferDetailsModal';
import { NavigationDrawer, type NavView } from './components/NavigationDrawer';
import { AuthModal, type AuthMode } from './components/AuthModal';
import { PlansPage } from './components/PlansPage';
import { AdminPanelPage } from './components/AdminPanelPage';
import { LightDismissDialog } from './components/LightDismissDialog';
import { AntigravityHomeCanvas } from './components/AntigravityHomeCanvas';
import { ViaIAGlobeHero } from './components/ViaIAGlobeHero';
import { CookieBanner } from './components/CookieBanner';
import {
  clearCookieConsent,
  loadCookieConsent,
  type CookiePreferences,
} from './services/cookieService';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { AccessibilityModal } from './components/AccessibilityModal';
import {
  applyAccessibilitySettingsToDom,
  loadAccessibilitySettings,
  saveAccessibilitySettings,
  speakPortuguese,
  stopSpeaking,
  type AccessibilitySettings,
} from './services/accessibilityService';

type ThemeMode = 'light' | 'dark';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function resolveViewFromPath(pathname: string): NavView {
  const clean = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (clean === '/painel' || clean === '/admin') return 'admin';
  if (clean === '/planos') return 'plans';
  if (clean === '/privacidade') return 'privacy';
  return 'home';
}

function viewToPath(view: NavView): string {
  if (view === 'admin') return '/painel';
  if (view === 'plans') return '/planos';
  if (view === 'privacy') return '/privacidade';
  return '/';
}

const GROUP_03_MEMBERS: string[] = [
  'Armando',
  'Darlan',
  'Guilherme',
  'Herbert',
  'João Vitor',
  'Maira',
  'Ully',
];

function hasCorePlanningDetails(c: TravelCriteria): boolean {
  const hasDest =
    c.destinations === 'ALL' || (Array.isArray(c.destinations) && c.destinations.length > 0);
  const hasOrigin = Boolean(c.origin);
  const hasDays = Boolean(c.minDays && c.maxDays);
  const hasPax = Boolean(c.passengers);
  // Assim que tiver origem + destino (ou destino + dias/pessoas/datas), já traz rota, voos ao vivo, hotéis, clima e fotos!
  return (hasDest && hasOrigin) || (hasDest && (hasDays || hasPax || Boolean(c.departureDateIso)));
}

function createChatMsgId(prefix: 'user' | 'ai'): string {
  return `${prefix}-${Date.now()}`;
}

function formatNowTimePtBr(): string {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function computeDefaultTripWindow(stayNights: number): { checkIn: string; checkOut: string } {
  const checkInDate = new Date(Date.now() + 18 * 86400000);
  const checkOutDate = new Date(checkInDate.getTime() + stayNights * 86400000);
  return {
    checkIn: checkInDate.toISOString().slice(0, 10),
    checkOut: checkOutDate.toISOString().slice(0, 10),
  };
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const attr = document.documentElement.getAttribute('data-theme');
    return attr === 'dark' ? 'dark' : 'light';
  });

  const [userId] = useState<string>(() => {
    const saved = localStorage.getItem('viaia_poc_current_user_id');
    if (saved) return saved;
    const generated = `viajante-br-${Math.floor(100 + Math.random() * 900)}`;
    localStorage.setItem('viaia_poc_current_user_id', generated);
    return generated;
  });

  const [activeView, setActiveView] = useState<NavView>(() =>
    resolveViewFromPath(window.location.pathname)
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navigateToView = (nextView: NavView) => {
    setActiveView(nextView);
    const targetPath = viewToPath(nextView);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view: nextView }, '', targetPath);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      setActiveView(resolveViewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [cookieConsent, setCookieConsent] = useState<CookiePreferences | null>(() =>
    loadCookieConsent()
  );
  const [cookieBannerForced, setCookieBannerForced] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [authSessionKey, setAuthSessionKey] = useState(0);
  const limitDialogTitleId = useId();
  const promptInputId = useId();
  const [user, setUser] = useState<ViaIAUser | null>(() => loadSavedUser());
  const [quotaPolicy, setQuotaPolicy] = useState<QuotaPolicy>(() => loadQuotaPolicy());
  const [serverQuota, setServerQuota] = useState<ServerIpQuotaSnapshot | null>(null);
  const [usageTick, setUsageTick] = useState(0);
  const [limitAlert, setLimitAlert] = useState<QuotaCheckResult | null>(null);
  const [pendingPlan, setPendingPlan] = useState<{ planId: PlanId; cycle: BillingCycle } | null>(
    null
  );

  const [a11yOpen, setA11yOpen] = useState(false);
  const [a11ySettings, setA11ySettings] = useState<AccessibilitySettings>(() => {
    const loaded = loadAccessibilitySettings();
    applyAccessibilitySettingsToDom(loaded);
    return loaded;
  });
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const voiceBaseTextRef = useRef<string>('');
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);

  const [criteria, setCriteria] = useState<TravelCriteria>(() => createInitialCriteria());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [hasStartedAlert, setHasStartedAlert] = useState(false);

  const [isAiThinking, setIsAiThinking] = useState(false);
  const [thinkingStage, setThinkingStage] = useState('Planejando sua viagem');
  const [streamingReply, setStreamingReply] = useState<string | null>(null);
  const [activeMapDestByMsg, setActiveMapDestByMsg] = useState<Record<string, string>>({});

  const [selectedOpportunity, setSelectedOpportunity] = useState<FlightOpportunity | null>(null);
  const [activeAlert, setActiveAlert] = useState<AlertRecord | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const latestUserTurnRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const shownDestCodesRef = useRef<Set<string>>(new Set());
  const lastShownRouteKeyRef = useRef<string>('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const hasConversation = messages.length > 0 || isAiThinking || Boolean(streamingReply);
  const lastUserMsgId = [...messages].reverse().find((m) => m.role === 'user')?.id || null;

  // Scroll estilo ChatGPT/Gemini: ancora suavemente a pergunta do usuário no topo da área visível
  // e NUNCA puxa a tela para o rodapé enquanto a resposta, fotos, mapa e voos crescem abaixo.
  useEffect(() => {
    if (!lastUserMsgId) return;
    const raf = window.requestAnimationFrame(() => {
      latestUserTurnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [lastUserMsgId]);

  useEffect(() => {
    if (!hasConversation) return;
    const updateScrollBtn = () => {
      const distFromBottom =
        document.documentElement.scrollHeight - (window.scrollY + window.innerHeight);
      setShowScrollBottom(distFromBottom > 320);
    };
    const raf = window.requestAnimationFrame(updateScrollBtn);
    window.addEventListener('scroll', updateScrollBtn, { passive: true });
    window.addEventListener('resize', updateScrollBtn, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', updateScrollBtn);
      window.removeEventListener('resize', updateScrollBtn);
    };
  }, [hasConversation, messages.length]);

  // Mantém o cursor SEMPRE ativo no campo de pergunta (Desktop e Mobile) ao transitar da Home
  // para o chat ou ao encerrar a resposta da IA, sem mover o scroll.
  const refocusPromptInput = useCallback(() => {
    const anyModalOpen =
      authOpen || a11yOpen || Boolean(selectedOpportunity) || Boolean(limitAlert);
    if (activeView !== 'home' || anyModalOpen) return;
    promptInputRef.current?.focus({ preventScroll: true });
  }, [activeView, authOpen, a11yOpen, selectedOpportunity, limitAlert]);

  useEffect(() => {
    if (activeView !== 'home') return;
    const raf = window.requestAnimationFrame(() => {
      refocusPromptInput();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [hasConversation, activeView, refocusPromptInput]);

  useEffect(() => {
    const titles: Record<NavView, string> = {
      home: 'ViaIA Brasil — Assistente Inteligente de Viagens',
      plans: 'Planos e Assinatura | ViaIA Brasil',
      privacy: 'Política de Privacidade | ViaIA Brasil',
      admin: 'Painel Administrativo | ViaIA Brasil',
    };
    document.title = titles[activeView];
  }, [activeView]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => window.clearInterval(id));
      recognitionRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const announce = useCallback((message: string) => {
    setLiveAnnouncement('');
    window.setTimeout(() => setLiveAnnouncement(message), 40);
  }, []);

  const handleUpdateA11ySettings = (next: AccessibilitySettings) => {
    setA11ySettings(next);
    saveAccessibilitySettings(next);
    applyAccessibilitySettingsToDom(next);
    if (!next.autoReadAloud) {
      stopSpeaking();
      setSpeakingMsgId(null);
    }
    announce('Preferências de acessibilidade atualizadas.');
  };

  const handleToggleSpeech = (msgId: string, text: string) => {
    if (speakingMsgId === msgId) {
      stopSpeaking();
      setSpeakingMsgId(null);
      announce('Leitura em voz alta interrompida.');
      return;
    }
    setSpeakingMsgId(msgId);
    const ok = speakPortuguese(text, () => setSpeakingMsgId(null));
    if (!ok) {
      setSpeakingMsgId(null);
      announce('Seu navegador não suporta leitura em voz alta.');
    }
  };

  const handleToggleVoiceInput = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setVoiceFeedback(null);
      announce('Microfone desativado.');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRecognitionAPI = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      const msg =
        'Reconhecimento de voz não disponível neste navegador. Experimente Chrome, Edge ou Safari atualizado.';
      setVoiceFeedback(msg);
      announce(msg);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'pt-BR';
      recognition.interimResults = true;
      recognition.continuous = false;

      voiceBaseTextRef.current = inputText.trim();

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceFeedback('Ouvindo você... fale seu destino, datas ou quantidade de pessoas.');
        announce('Microfone ativo. Pode falar seu pedido de viagem.');
      };

      recognition.onresult = (event) => {
        let spoken = '';
        for (let i = 0; i < event.results.length; i += 1) {
          spoken += event.results[i][0].transcript;
        }
        const prefix = voiceBaseTextRef.current ? `${voiceBaseTextRef.current} ` : '';
        setInputText(`${prefix}${spoken}`.trimStart());
      };

      recognition.onerror = (event) => {
        const errText =
          event.error === 'not-allowed'
            ? 'Permissão de microfone negada. Libere o microfone no navegador para falar.'
            : 'Não foi possível captar sua voz agora. Tente falar novamente.';
        setVoiceFeedback(errText);
        announce(errText);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
        setVoiceFeedback(null);
        announce('Transcrição concluída. Revise ou pressione Enter para enviar.');
        promptInputRef.current?.focus();
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceFeedback('Não foi possível iniciar o microfone neste dispositivo.');
    }
  }, [announce, inputText, isListening]);

  useEffect(() => {
    const onGlobalKeyDown = (event: KeyboardEvent) => {
      if (event.altKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        handleToggleVoiceInput();
      } else if (event.key === 'Escape' && speakingMsgId) {
        stopSpeaking();
        setSpeakingMsgId(null);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [handleToggleVoiceInput, speakingMsgId]);

  const toggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('viaia_theme', next);
    } catch {
      // ignore
    }
    const meta = document.getElementById('meta-theme-color');
    if (meta) {
      meta.setAttribute('content', next === 'dark' ? '#09090b' : '#ffffff');
    }
  };

  const openAuthModal = (mode: AuthMode = 'signin') => {
    setAuthMode(mode);
    setAuthSessionKey((k) => k + 1);
    setAuthOpen(true);
  };

  const handleAuthenticated = (signedInUser: ViaIAUser) => {
    if (pendingPlan) {
      const upgraded: ViaIAUser = {
        ...signedInUser,
        plan: pendingPlan.planId,
        billingCycle: pendingPlan.cycle,
      };
      saveUser(upgraded);
      setUser(upgraded);
      setPendingPlan(null);
      return;
    }
    setUser(signedInUser);
  };

  const handleSignOut = () => {
    clearUser();
    setUser(null);
  };

  const handleClearAllLocalData = () => {
    clearUser();
    clearCookieConsent();
    clearAllUsageRecords();
    try {
      localStorage.removeItem('viaia_local_accounts_v1');
      localStorage.removeItem('viaia_poc_current_user_id');
      localStorage.removeItem('viaia_telemetry_events_v1');
    } catch {
      // ignore
    }
    setUser(null);
    setCookieConsent(null);
    setCookieBannerForced(false);
    setUsageTick((t) => t + 1);
  };

  const handleSelectPlan = (planId: PlanId, cycle: BillingCycle) => {
    if (!user) return;
    const updated: ViaIAUser = { ...user, plan: planId, billingCycle: cycle };
    saveUser(updated);
    setUser(updated);
  };

  const handleNewConversation = () => {
    timersRef.current.forEach((id) => window.clearInterval(id));
    timersRef.current = [];
    shownDestCodesRef.current.clear();
    lastShownRouteKeyRef.current = '';
    setActiveMapDestByMsg({});
    setMessages([]);
    setCriteria(createInitialCriteria());
    setInputText('');
    setIsAiThinking(false);
    setStreamingReply(null);
    setHasStartedAlert(false);
    navigateToView('home');
  };

  const buildSearchableCriteria = (c: TravelCriteria): TravelCriteria => ({
    ...c,
    origin: c.origin || 'GRU_CGH',
    destinations: c.destinations || 'ALL',
    period: c.period || 'Próximos 90 dias (datas flexíveis)',
    flexibility: c.flexibility || 'flexible_month',
    minDays: c.minDays ?? 5,
    maxDays: c.maxDays ?? 7,
    passengers: c.passengers ?? 2,
    maxBudgetPerPerson: c.maxBudgetPerPerson ?? 'REFERENCE',
  });

  const currentAccountKey = user ? user.email.toLowerCase() : GUEST_USAGE_KEY;
  const currentPlan: PlanId = user?.plan || 'free';
  const isAccountBlocked = user?.status === 'blocked';
  void usageTick;

  const syncServerQuota = useCallback(
    async (recordVisit = false) => {
      const snap = await fetchServerQuotaStatus({
        plan: currentPlan,
        email: user?.email || null,
        name: user?.name || null,
        isAccountBlocked,
        recordVisit,
      });
      if (snap) {
        setServerQuota(snap);
        setQuotaPolicy(snap.policy);
      }
      return snap;
    },
    [currentPlan, user?.email, user?.name, isAccountBlocked]
  );

  // Registra acesso do dispositivo por IP na nuvem (Cloudflare KV) e re-sincroniza ao voltar à aba
  // para refletir instantaneamente qualquer liberação ou bloqueio feito remotamente no /painel.
  useEffect(() => {
    let cancelled = false;
    fetchServerQuotaStatus({
      plan: currentPlan,
      email: user?.email || null,
      name: user?.name || null,
      isAccountBlocked,
      recordVisit: true,
    }).then((snap) => {
      if (!cancelled && snap) {
        setServerQuota(snap);
        setQuotaPolicy(snap.policy);
      }
    });

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncServerQuota(false);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [currentPlan, user?.email, user?.name, isAccountBlocked, syncServerQuota]);

  const localMessageQuota = checkAccountQuota({
    accountKey: currentAccountKey,
    plan: currentPlan,
    isBlocked: isAccountBlocked,
    action: 'message',
    policy: quotaPolicy,
  });

  const localFlightQuota = checkAccountQuota({
    accountKey: currentAccountKey,
    plan: currentPlan,
    isBlocked: isAccountBlocked,
    action: 'flight',
    policy: quotaPolicy,
  });

  const messageQuota = serverQuota ? serverQuota.messageQuota : localMessageQuota;
  const flightQuota = serverQuota ? serverQuota.flightQuota : localFlightQuota;

  const activeCooldownResetAt =
    (!messageQuota.allowed && messageQuota.resetAt) ||
    (!flightQuota.allowed && flightQuota.resetAt) ||
    limitAlert?.resetAt ||
    null;

  const [countdownNowMs, setCountdownNowMs] = useState<number>(() => Date.now());

  // Timer regressivo ao vivo (1s) estilo ChatGPT / Gemini — re-sincroniza automaticamente ao zerar 24h
  useEffect(() => {
    if (!activeCooldownResetAt) return;
    const targetMs = new Date(activeCooldownResetAt).getTime();
    if (!Number.isFinite(targetMs)) return;

    const timerId = window.setInterval(() => {
      const now = Date.now();
      setCountdownNowMs(now);
      if (now >= targetMs) {
        window.clearInterval(timerId);
        void syncServerQuota(false);
        setLimitAlert(null);
      }
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [activeCooldownResetAt, syncServerQuota]);

  const msgCountdown = formatCountdownClock(messageQuota.resetAt, countdownNowMs);
  const flightCountdown = formatCountdownClock(flightQuota.resetAt, countdownNowMs);
  const modalCountdown = formatCountdownClock(
    limitAlert?.resetAt || activeCooldownResetAt,
    countdownNowMs
  );

  // Notificação efêmera e não-intrusiva de cota (evita barra fixa atrapalhando a leitura!):
  // 1) Avisa 1x no início que o usuário tem 5 mensagens grátis e some automaticamente após 4,5s
  // 2) Só reaparece quando estiver próximo do limite (restando 1 msg ou voos esgotados) e também pode sumir/fechar
  const [floatingQuotaNotice, setFloatingQuotaNotice] = useState<{
    text: string;
    tone: 'info' | 'warning';
    showUpgrade: boolean;
  } | null>(null);
  const initialQuotaToastShownRef = useRef(false);
  const lastWarnToastKeyRef = useRef('');
  const quotaToastTimerRef = useRef<number | null>(null);

  const showEphemeralQuotaNotice = useCallback(
    (
      notice: { text: string; tone: 'info' | 'warning'; showUpgrade: boolean },
      durationMs: number
    ) => {
      if (quotaToastTimerRef.current) {
        window.clearTimeout(quotaToastTimerRef.current);
      }
      setFloatingQuotaNotice(notice);
      quotaToastTimerRef.current = window.setTimeout(() => {
        setFloatingQuotaNotice(null);
        quotaToastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (quotaToastTimerRef.current) {
        window.clearTimeout(quotaToastTimerRef.current);
      }
    };
  }, []);

  // Primeiro alerta único: "Você tem 5 mensagens gratuitas neste ciclo de 24h" -> some após 4,5s
  useEffect(() => {
    if (
      activeView !== 'home' ||
      currentPlan !== 'free' ||
      !messageQuota.allowed ||
      initialQuotaToastShownRef.current
    ) {
      return;
    }
    initialQuotaToastShownRef.current = true;
    const raf = window.requestAnimationFrame(() => {
      showEphemeralQuotaNotice(
        {
          text:
            messageQuota.used === 0
              ? `Plano Grátis: você tem ${messageQuota.limit} mensagens gratuitas neste ciclo de 24h.`
              : `Plano Grátis: restam ${messageQuota.remaining} de ${messageQuota.limit} mensagens gratuitas.`,
          tone: 'info',
          showUpgrade: false,
        },
        4500
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    activeView,
    currentPlan,
    messageQuota.allowed,
    messageQuota.limit,
    messageQuota.remaining,
    messageQuota.used,
    showEphemeralQuotaNotice,
  ]);

  // Alerta de proximidade do limite (só dispara quando restar 1 mensagem ou voos esgotarem)
  useEffect(() => {
    if (activeView !== 'home' || currentPlan !== 'free' || !messageQuota.allowed) return;

    const isLastMessage = messageQuota.remaining === 1 && messageQuota.used > 0;
    const flightsExhausted = !flightQuota.allowed;
    if (!isLastMessage && !flightsExhausted) return;

    const warnKey = `${isLastMessage ? `last-msg-${messageQuota.used}` : ''}|${flightsExhausted ? `no-flight-${flightQuota.used}` : ''}`;
    if (warnKey === lastWarnToastKeyRef.current) return;
    lastWarnToastKeyRef.current = warnKey;

    const raf = window.requestAnimationFrame(() => {
      showEphemeralQuotaNotice(
        {
          text: isLastMessage
            ? `Atenção: falta apenas 1 mensagem gratuita (${messageQuota.used}/${messageQuota.limit}).`
            : `Buscas de voos ao vivo esgotadas (${flightQuota.used}/${flightQuota.limit})${
                flightCountdown.isActive ? ` · libera em ${flightCountdown.compact}` : ' · libera em 24h'
              }.`,
          tone: 'warning',
          showUpgrade: true,
        },
        6500
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, [
    activeView,
    currentPlan,
    messageQuota.allowed,
    messageQuota.remaining,
    messageQuota.used,
    messageQuota.limit,
    flightQuota.allowed,
    flightQuota.used,
    flightQuota.limit,
    flightCountdown.isActive,
    flightCountdown.compact,
    showEphemeralQuotaNotice,
  ]);

  const handleSendMessage = async (customText?: string) => {
    if (isAiThinking || streamingReply) return;

    const textToSend = (customText ?? inputText).trim();
    if (!textToSend) return;

    // Verificação e consumo autoritativo por IP no servidor (Cloudflare KV) com fallback local
    const serverConsume = await consumeServerQuota({
      action: 'message',
      plan: currentPlan,
      email: user?.email || null,
      name: user?.name || null,
      isAccountBlocked,
    });

    if (serverConsume) {
      setServerQuota(serverConsume.snapshot);
      setQuotaPolicy(serverConsume.snapshot.policy);
      if (!serverConsume.allowed) {
        setLimitAlert(serverConsume.check);
        return;
      }
    } else {
      const msgCheck = checkAccountQuota({
        accountKey: currentAccountKey,
        plan: currentPlan,
        isBlocked: isAccountBlocked,
        action: 'message',
        policy: quotaPolicy,
      });
      if (!msgCheck.allowed) {
        setLimitAlert(msgCheck);
        return;
      }
    }

    incrementAccountUsage(currentAccountKey, 'message', currentPlan);
    setUsageTick((t) => t + 1);

    if (!hasStartedAlert) {
      setHasStartedAlert(true);
      recordTelemetryEvent(userId, 'alert_started', { initialPrompt: textToSend.slice(0, 60) });
    }

    const userMsg: ChatMessage = {
      id: createChatMsgId('user'),
      role: 'user',
      content: textToSend,
      timestamp: formatNowTimePtBr(),
    };

    const historyPayload = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-6)
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (!customText) {
      setInputText('');
      // Mantém cursor e teclado ativos imediatamente no Desktop e Mobile (iOS/Android exigem foco síncrono no evento)
      promptInputRef.current?.focus({ preventScroll: true });
      window.requestAnimationFrame(() => {
        promptInputRef.current?.focus({ preventScroll: true });
      });
    }

    setIsAiThinking(true);
    setThinkingStage('Pensando na melhor rota');

    // 1. Trava imediata no cliente para rotas internacionais, saudações e pedidos abertos de "3 exemplos no Brasil"
    const intlLocalCheck = detectInternationalTravelIntent(textToSend);
    const greetingCheck = detectSimpleGreeting(textToSend);
    const threeFastCheck =
      !intlLocalCheck.isInternational && !greetingCheck.isGreeting
        ? detectThreeSuggestionsFastPath(textToSend, shownDestCodesRef.current)
        : { matched: false, assistantReply: '', quickReplies: [] as string[] };

    let agentResult;
    if (intlLocalCheck.isInternational) {
      agentResult = {
        ...processUserMessage(textToSend, criteria),
        aiMeta: {
          provider: 'local_nlu' as const,
          providerLabel: 'Trava Brasil · ViaIA',
          model: 'scope-guard-br',
          latencyMs: 8,
          isRealAI: false,
        },
      };
    } else if (greetingCheck.isGreeting) {
      const openerMap = {
        bom_dia: 'Bom dia! ☀️ Que ótimo te ver por aqui.',
        boa_tarde: 'Boa tarde! ✨ Que ótimo te ver por aqui.',
        boa_noite: 'Boa noite! 🌙 Que ótimo te ver por aqui.',
        ola: 'Olá! ✨ Que ótimo te ver por aqui.',
      };
      agentResult = {
        updatedCriteria: criteria,
        newlyExtracted: [],
        scopeWarnings: [],
        assistantReply: `${openerMap[greetingCheck.salutation]} Eu sou a **ViaIA**, sua especialista em viagens pelo Brasil.\n\nEscolha uma das opções abaixo ou me conte sua ideia de viagem (cidade de saída, destino, dias e pessoas) para eu preparar tudo sob medida:`,
        quickReplies: [
          'Me dê 3 exemplos de viagem no Brasil',
          'Maceió saindo de SP · 5 dias · 2 pessoas',
          'Gramado saindo de SP · 4 dias · casal',
        ],
        isReadyForSummary: false,
        aiMeta: {
          provider: 'local_nlu' as const,
          providerLabel: 'ViaIA Instant',
          model: 'fast-greeting-v1',
          latencyMs: 5,
          isRealAI: true,
        },
      };
    } else if (threeFastCheck.matched) {
      agentResult = {
        updatedCriteria: criteria,
        newlyExtracted: [],
        scopeWarnings: [],
        assistantReply: threeFastCheck.assistantReply,
        quickReplies: threeFastCheck.quickReplies,
        isReadyForSummary: false,
        aiMeta: {
          provider: 'local_nlu' as const,
          providerLabel: 'ViaIA Curadoria Instantânea',
          model: 'fast-showcase-br-v1',
          latencyMs: 6,
          isRealAI: true,
        },
      };
    } else {
      agentResult = await sendChatToOrchestrator({
        message: textToSend,
        currentCriteria: criteria,
        history: historyPayload,
      });
    }

    const nextCriteria = agentResult.updatedCriteria;
    setCriteria(nextCriteria);

    const isInternationalBlocked =
      intlLocalCheck.isInternational ||
      (agentResult.scopeWarnings || []).some((w) => /internaciona/i.test(w));

    // 2. Fotografias editoriais (2 imagens reais por local, nunca incluindo a cidade de origem)
    const visuals =
      isInternationalBlocked || greetingCheck.isGreeting
        ? []
        : detectVisualDestinations(
            agentResult.assistantReply,
            nextCriteria,
            shownDestCodesRef.current
          );
    for (const v of visuals) {
      shownDestCodesRef.current.add(v.code);
    }
    const visualCodes = visuals.map((v) => v.code);

    // 3. Fluxo consultivo inteligente: AGUARDA decisão/opção do usuário antes de disparar voos e roteiro automático!
    const lowerSent = textToSend
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const explicitFlightAsk =
      /\b(ver voos|mostre os voos|mostrar voos|buscar voos|buscar agora|ver passagens|quanto custa|pode buscar|montar roteiro|monta o roteiro|roteiro completo|foco economico|foco conforto|apenas voos diretos|datas flexiveis|confirmo|fechado|pode gerar|quero ver os voos)\b/.test(
        lowerSent
      );

    // Verifica se o destino já havia sido apresentado em um turno anterior (usuário está confirmando sua decisão agora)
    const prevDestKey = Array.isArray(criteria.destinations)
      ? criteria.destinations.join(',')
      : '';
    const nextDestKey = Array.isArray(nextCriteria.destinations)
      ? nextCriteria.destinations.join(',')
      : '';
    const isFollowUpDecisionOnSameDest =
      Boolean(prevDestKey) &&
      prevDestKey === nextDestKey &&
      messages.some((m) => m.role === 'assistant');

    const planComplete = hasCorePlanningDetails(nextCriteria) || agentResult.isReadyForSummary;
    const shouldFetchFlights =
      !isInternationalBlocked &&
      !greetingCheck.isGreeting &&
      (explicitFlightAsk || (planComplete && isFollowUpDecisionOnSameDest));

    // Garante opções de escolha claras quando ainda aguardamos a decisão do usuário
    let effectiveQuickReplies = agentResult.quickReplies || [];
    if (!shouldFetchFlights && !isInternationalBlocked && effectiveQuickReplies.length === 0) {
      if (planComplete) {
        effectiveQuickReplies = [
          'Buscar voos e montar roteiro agora',
          'Foco econômico (melhor preço)',
          'Foco conforto (hotel 4 estrelas)',
          'Apenas voos diretos',
        ];
      }
    }
    if (shouldFetchFlights) {
      effectiveQuickReplies = [];
    }

    // 4. Carregamento sincronizado: NÃO exibimos mapa vazio antes da confirmação ou antes dos voos/lugares carregarem!
    // Passagens, Mapa (Rota + Lugares/Restaurantes) e Roteiro Completo entram juntos e alinhados quando a busca finaliza.
    const initialRoutePreview: { originCode: string; destinationCodes: string[] } | undefined = undefined;

    // 5. Exibe a resposta da IA IMEDIATAMENTE com streaming ágil e confortável (estilo ChatGPT/Gemini)
    setIsAiThinking(false);
    const aiMsgId = createChatMsgId('ai');
    const words = agentResult.assistantReply.split(' ');
    let idx = 0;
    setStreamingReply(words[0] || '');

    const step = Math.max(2, Math.ceil(words.length / 26));
    const interval = window.setInterval(() => {
      idx += step;
      if (idx >= words.length) {
        window.clearInterval(interval);
        setStreamingReply(null);

        let willHydrateLiveDetails = false;
        if (shouldFetchFlights) {
          const flightQuotaCheck = serverQuota
            ? serverQuota.flightQuota
            : checkAccountQuota({
                accountKey: currentAccountKey,
                plan: currentPlan,
                isBlocked: isAccountBlocked,
                action: 'flight',
                policy: quotaPolicy,
              });
          if (!flightQuotaCheck.allowed) {
            setLimitAlert(flightQuotaCheck);
          } else {
            willHydrateLiveDetails = true;
          }
        }

        const aiMsg: ChatMessage = {
          id: aiMsgId,
          role: 'assistant',
          content: agentResult.assistantReply,
          timestamp: formatNowTimePtBr(),
          visualDestinationCodes: visualCodes,
          routePreview: initialRoutePreview,
          isLoadingDetails: willHydrateLiveDetails,
          loadingDetailsLabel: willHydrateLiveDetails
            ? 'Buscando voos ao vivo em BRL, hotéis reais, clima e roteiro completo...'
            : undefined,
          scopeWarnings: agentResult.scopeWarnings,
          quickReplies: effectiveQuickReplies,
        };
        setMessages((prev) => [...prev, aiMsg]);
        window.requestAnimationFrame(() => refocusPromptInput());

        if (a11ySettings.autoReadAloud) {
          setSpeakingMsgId(aiMsg.id);
          speakPortuguese(aiMsg.content, () => setSpeakingMsgId(null));
        }

        // 6. Hidratação progressiva em segundo plano (Voos + Estúdio em PARALELO, sem pular o scroll!)
        if (willHydrateLiveDetails) {
          incrementAccountUsage(currentAccountKey, 'flight', currentPlan);
          setUsageTick((t) => t + 1);

          const safeDests =
            Array.isArray(nextCriteria.destinations) && nextCriteria.destinations.length > 0
              ? nextCriteria.destinations.filter((c) => !isSameMetro(c, nextCriteria.origin))
              : visualCodes.length > 0
                ? visualCodes.filter((c) => !isSameMetro(c, nextCriteria.origin))
                : 'ALL';

          const criteriaForSearch = buildSearchableCriteria({
            ...nextCriteria,
            destinations:
              Array.isArray(safeDests) && safeDests.length > 0 ? safeDests : 'ALL',
          });

          const knownPrimaryDest =
            Array.isArray(criteriaForSearch.destinations) &&
            criteriaForSearch.destinations.length > 0
              ? criteriaForSearch.destinations[0]
              : null;

          void (async () => {
            try {
              // Consome e valida a cota de busca ao vivo no servidor por IP (Cloudflare KV)
              const flightServerConsume = await consumeServerQuota({
                action: 'flight',
                plan: currentPlan,
                email: user?.email || null,
                name: user?.name || null,
                isAccountBlocked,
              });
              if (flightServerConsume) {
                setServerQuota(flightServerConsume.snapshot);
                setQuotaPolicy(flightServerConsume.snapshot.policy);
                if (!flightServerConsume.allowed) {
                  setLimitAlert(flightServerConsume.check);
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === aiMsgId
                        ? { ...m, isLoadingDetails: false, loadingDetailsLabel: undefined }
                        : m
                    )
                  );
                  return;
                }
              }

              const stayNights = criteriaForSearch.minDays || 5;
              const fallbackDates = computeDefaultTripWindow(stayNights);
              const defaultCheckIn = criteriaForSearch.departureDateIso || fallbackDates.checkIn;
              const defaultCheckOut = criteriaForSearch.returnDateIso || fallbackDates.checkOut;

              const flightsPromise = searchRealBrazilianFlights({
                criteria: criteriaForSearch,
                maxResults: 4,
                skipAiEnrichment: true,
              });
              const earlyBundlePromise = knownPrimaryDest
                ? fetchDestinationBundle({
                    destinationCode: knownPrimaryDest,
                    checkInIso: defaultCheckIn,
                    checkOutIso: defaultCheckOut,
                    nights: stayNights,
                    passengers: criteriaForSearch.passengers || 2,
                    bestFlightPerPerson: 0,
                  })
                : Promise.resolve(null);

              const [searchRes, earlyBundle] = await Promise.all([
                flightsPromise,
                earlyBundlePromise,
              ]);

              const foundFlights = searchRes.opportunities;
              const liveSearchSummary = searchRes.liveSearchSummary;
              const primaryFlight = foundFlights[0];

              let finalBundle = earlyBundle || undefined;
              const targetBundleCode =
                primaryFlight?.destinationCode || liveSearchSummary?.destinationCode || null;

              if (!finalBundle && targetBundleCode) {
                const fetched = await fetchDestinationBundle({
                  destinationCode: targetBundleCode,
                  checkInIso:
                    primaryFlight?.departureDateIso ||
                    liveSearchSummary?.departureDateIso ||
                    defaultCheckIn,
                  checkOutIso:
                    primaryFlight?.returnDateIso ||
                    liveSearchSummary?.returnDateIso ||
                    defaultCheckOut,
                  nights: primaryFlight?.stayDays || liveSearchSummary?.stayDays || stayNights,
                  passengers:
                    primaryFlight?.passengers ||
                    liveSearchSummary?.passengers ||
                    criteriaForSearch.passengers ||
                    2,
                  bestFlightPerPerson: primaryFlight?.pricePerPerson || 0,
                });
                if (fetched) finalBundle = fetched;
              } else if (finalBundle && primaryFlight && primaryFlight.pricePerPerson > 0) {
                const pax = primaryFlight.passengers || finalBundle.passengers || 2;
                const hotelTotal = finalBundle.flightPlusHotelEstimate?.hotelTotal || 0;
                const packageTotal = primaryFlight.pricePerPerson * pax + hotelTotal;
                finalBundle = {
                  ...finalBundle,
                  nights: primaryFlight.stayDays || finalBundle.nights,
                  passengers: pax,
                  flightPlusHotelEstimate: {
                    flightPerPerson: primaryFlight.pricePerPerson,
                    hotelTotal,
                    packageTotal,
                    packagePerPerson: Math.round(packageTotal / Math.max(1, pax)),
                  },
                };
              }

              const originCode = criteriaForSearch.origin || 'GRU_CGH';
              const routeDests = (
                Array.isArray(criteriaForSearch.destinations) &&
                criteriaForSearch.destinations.length > 0
                  ? criteriaForSearch.destinations
                  : foundFlights.length > 0
                    ? Array.from(new Set(foundFlights.map((f) => f.destinationCode)))
                    : liveSearchSummary
                      ? [liveSearchSummary.destinationCode]
                      : []
              ).filter((c) => !isSameMetro(c, originCode));

              let hydratedRoutePreview: { originCode: string; destinationCodes: string[] } | undefined;
              if (routeDests.length > 0) {
                const routeKey = `${originCode}:${routeDests.join(',')}`;
                lastShownRouteKeyRef.current = routeKey;
                hydratedRoutePreview = { originCode, destinationCodes: routeDests };
              }

              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? {
                        ...m,
                        routePreview: hydratedRoutePreview,
                        inlineFlights: foundFlights,
                        liveSearchSummary,
                        destinationBundle: finalBundle,
                        isLoadingDetails: false,
                        loadingDetailsLabel: undefined,
                      }
                    : m
                )
              );

              recordTelemetryEvent(userId, 'alert_config_completed');
              recordTelemetryEvent(userId, 'alert_activated', {
                origin: originCode,
                opportunitiesFound: foundFlights.length,
              });
              if (foundFlights.length > 0) {
                registerUserReceivedOpportunities(userId);
              }
            } catch {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? { ...m, isLoadingDetails: false, loadingDetailsLabel: undefined }
                    : m
                )
              );
            }
          })();
        }
      } else {
        setStreamingReply(words.slice(0, idx + 1).join(' '));
      }
    }, 24);

    timersRef.current.push(interval);
  };

  const handleSelectOpportunity = (opp: FlightOpportunity) => {
    setSelectedOpportunity(opp);
    recordTelemetryEvent(userId, 'offer_viewed', {
      opportunityId: opp.id,
      destination: opp.destinationCity,
      pricePerPerson: opp.pricePerPerson,
    });
    recordTelemetryEvent(userId, 'offer_click_buy', {
      opportunityId: opp.id,
      destination: opp.destinationCity,
      pricePerPerson: opp.pricePerPerson,
    });
  };

  const handleRedirectToAirline = (opp: FlightOpportunity) => {
    recordTelemetryEvent(userId, 'offer_redirect', {
      opportunityId: opp.id,
      airline: opp.airline,
      destination: opp.destinationCity,
    });
  };

  const handleDeclareOutcome = (
    opp: FlightOpportunity,
    outcome: PurchaseOutcome,
    outcomeLabel: string,
    stopMonitoring: boolean
  ) => {
    if (outcome === 'bought') {
      recordTelemetryEvent(userId, 'purchase_declared', {
        opportunityId: opp.id,
        destination: opp.destinationCity,
        pricePerPerson: opp.pricePerPerson,
        unverifiedDeclaration: true,
      });
    }
    if (activeAlert) {
      setActiveAlert({
        ...activeAlert,
        status: stopMonitoring ? 'paused' : activeAlert.status,
        declarations: [
          {
            opportunityId: opp.id,
            destinationCity: opp.destinationCity,
            pricePerPerson: opp.pricePerPerson,
            totalPrice: opp.totalPrice,
            outcome,
            outcomeLabel,
            timestamp: new Date().toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            unverifiedUserDeclaration: true,
          },
          ...activeAlert.declarations,
        ],
      });
    }
  };

  const renderFormattedMarkdown = (text: string) => {
    const parts = text.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const renderPromptBox = (placeholder: string) => {
    const isLocked = !messageQuota.allowed;
    return (
      <div className="composer-shell">
        {isLocked ? (
          <div className="quota-blocked-banner" role="alert">
            <div className="quota-blocked-copy">
              <Lock size={15} aria-hidden="true" />
              <div>
                <strong>Limite gratuito atingido · libera em 24h</strong>
                <span>
                  {msgCountdown.isActive
                    ? `Libera em ${msgCountdown.unlockTimeLabel} ou assine para continuar agora.`
                    : 'Assine ViaIA Plus ou Pro para desbloquear imediatamente.'}
                </span>
              </div>
            </div>
            <div className="quota-blocked-actions">
              {msgCountdown.isActive && (
                <span
                  className="quota-countdown-pill"
                  aria-label={`Tempo restante para nova liberação gratuita: ${msgCountdown.hms}`}
                >
                  <Clock size={12} aria-hidden="true" />
                  <span>{msgCountdown.hms}</span>
                </span>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigateToView('plans')}
              >
                <Crown size={13} aria-hidden="true" />
                <span>Assinar</span>
              </button>
              {!user && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => openAuthModal('signin')}
                >
                  Entrar
                </button>
              )}
            </div>
          </div>
        ) : (
          floatingQuotaNotice && (
            <div
              className={`quota-floating-toast ${floatingQuotaNotice.tone === 'warning' ? 'is-warning' : ''}`}
              role="status"
              aria-live="polite"
            >
              <span className="quota-floating-text">
                <Sparkles size={12} aria-hidden="true" />
                <span>{floatingQuotaNotice.text}</span>
              </span>
              <div className="quota-floating-actions">
                {floatingQuotaNotice.showUpgrade && (
                  <button
                    type="button"
                    className="quota-upgrade-link"
                    onClick={() => {
                      setFloatingQuotaNotice(null);
                      navigateToView('plans');
                    }}
                  >
                    Fazer upgrade
                  </button>
                )}
                <button
                  type="button"
                  className="quota-toast-close"
                  onClick={() => setFloatingQuotaNotice(null)}
                  aria-label="Fechar aviso de mensagens"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </div>
            </div>
          )
        )}

        {voiceFeedback && (
          <div className="voice-status-bar" role="status">
            <Mic size={14} aria-hidden="true" />
            <span>{voiceFeedback}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage();
          }}
        >
          <label htmlFor={promptInputId} className="visually-hidden">
            Digite ou fale sua mensagem para a ViaIA planejar sua viagem no Brasil
          </label>
          <div className={`composer-box ${isLocked ? 'is-locked' : ''} ${isListening ? 'is-listening' : ''}`}>
            <textarea
              ref={promptInputRef}
              id={promptInputId}
              className="prompt-input"
              rows={1}
              placeholder={
                isLocked
                  ? msgCountdown.isActive
                    ? `Libera em ${msgCountdown.hms} · ou assine`
                    : 'Limite atingido · assine para liberar'
                  : isListening
                    ? 'Ouvindo você...'
                    : placeholder
              }
              value={inputText}
              disabled={isLocked}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
            />

            <div className="composer-actions">
              <button
                type="button"
                className={`mic-circle-btn ${isListening ? 'is-listening' : ''}`}
                disabled={isLocked || isAiThinking || Boolean(streamingReply)}
                onClick={handleToggleVoiceInput}
                aria-label={
                  isListening
                    ? 'Parar gravação de voz'
                    : 'Falar pedido por microfone (atalho Alt + M)'
                }
                aria-pressed={isListening}
                title={isListening ? 'Parar microfone' : 'Falar por voz (Alt + M)'}
              >
                {isListening ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
              </button>

              <button
                type="submit"
                className="send-circle-btn"
                disabled={isLocked || isAiThinking || Boolean(streamingReply) || !inputText.trim()}
                aria-label="Enviar mensagem"
                title="Enviar mensagem"
              >
                <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  };

  const renderFooter = () => (
    <footer className="viaia-footer" aria-label="Créditos e privacidade do projeto ViaIA">
      <div className="viaia-footer-inner">
        <span className="viaia-footer-brand">ViaIA Brasil · Grupo 03</span>
        <span className="viaia-footer-dot" aria-hidden="true">
          •
        </span>
        <span className="viaia-footer-members">{GROUP_03_MEMBERS.join(' · ')}</span>
      </div>
      <div className="viaia-footer-links">
        <button
          type="button"
          className="viaia-footer-link"
          onClick={() => navigateToView('privacy')}
        >
          Política de Privacidade
        </button>
        <span className="viaia-footer-dot" aria-hidden="true">
          ·
        </span>
        <button
          type="button"
          className="viaia-footer-link"
          onClick={() => setCookieBannerForced(true)}
        >
          Cookies
        </button>
      </div>
    </footer>
  );

  const showHomeAmbient = activeView === 'home' && !hasConversation;
  const showCookieBanner = cookieBannerForced || (activeView === 'home' && !cookieConsent);

  const handleCloseDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  return (
    <div className={`ai-app-frame ${desktopSidebarOpen ? 'is-sidebar-expanded' : ''}`}>
      {/* Skip Link acessível por teclado (WCAG 2.4.1) */}
      <a href="#main-content" className="skip-link visually-hidden">
        Ir para o conteúdo principal
      </a>

      {/* Região live centralizada para leitores de tela */}
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Menu Lateral Esquerdo Vertical (Desktop estilo ChatGPT/Gemini + Drawer Mobile) */}
      <NavigationDrawer
        id="viaia-nav-drawer"
        mobileOpen={drawerOpen}
        onCloseMobile={handleCloseDrawer}
        desktopExpanded={desktopSidebarOpen}
        onToggleDesktop={() => setDesktopSidebarOpen((prev) => !prev)}
        activeView={activeView}
        theme={theme}
        user={user}
        onNavigateHome={() => navigateToView('home')}
        onNewConversation={handleNewConversation}
        onNavigatePlans={() => navigateToView('plans')}
        onNavigatePrivacy={() => navigateToView('privacy')}
        onOpenAccessibility={() => setA11yOpen(true)}
        onOpenAuth={(mode) => openAuthModal(mode)}
        onSignOut={handleSignOut}
        onToggleTheme={toggleTheme}
      />

      <div className="ai-shell">
        {/* Efeito Antigravity na Home (bolinhas voando + micro-ícones sutis) */}
        {showHomeAmbient && (
          <AntigravityHomeCanvas theme={theme} reduceMotion={a11ySettings.reduceMotion} />
        )}

        {/* Barra Superior Ultra-Limpa (controles movidos para a barra vertical esquerda) */}
        <header
          className={`minimal-header ${hasConversation || activeView !== 'home' ? 'has-conversation' : ''}`}
        >
          <div className="header-left">
            <button
              type="button"
              className="icon-btn mobile-menu-trigger"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menu"
              aria-expanded={drawerOpen}
              aria-controls="viaia-nav-drawer"
              title="Menu"
            >
              <Menu size={20} />
            </button>

            <button
              type="button"
              className="brand-minimal"
              onClick={handleNewConversation}
              title="Voltar ao início"
            >
              <ViaIALogo size={26} showWordmark />
            </button>
          </div>
        </header>

        {/* PÁGINA DE ASSINATURA DE PLANOS VIAIA */}
        {activeView === 'plans' ? (
          <div className="plans-layout">
            <PlansPage
              user={user}
              quotaPolicy={quotaPolicy}
              onBackHome={() => navigateToView('home')}
              onRequestAuth={(planChoice) => {
                if (planChoice) setPendingPlan(planChoice);
                openAuthModal('signin');
              }}
              onSelectPlan={handleSelectPlan}
            />
            {renderFooter()}
          </div>
        ) : activeView === 'admin' ? (
          <div className="plans-layout">
            <AdminPanelPage
              currentUser={user}
              onBackHome={() => navigateToView('home')}
              onNavigatePlans={() => navigateToView('plans')}
              onSyncUser={(synced) => setUser(synced)}
              onPolicyChanged={(nextPolicy) => {
                setQuotaPolicy(nextPolicy);
                void syncServerQuota(false);
              }}
              onUsageChanged={() => {
                setUsageTick((t) => t + 1);
                void syncServerQuota(false);
              }}
            />
            {renderFooter()}
          </div>
        ) : activeView === 'privacy' ? (
          <div className="plans-layout">
            <PrivacyPolicyPage
              onBackHome={() => navigateToView('home')}
              onOpenCookieSettings={() => setCookieBannerForced(true)}
              onClearAllLocalData={handleClearAllLocalData}
            />
            {renderFooter()}
          </div>
        ) : !hasConversation ? (
          <div className="welcome-layout">
            <main id="main-content" className="welcome-stage">
              <ViaIAGlobeHero />

              <div className="welcome-copy">
                <h1 className="welcome-heading">Para onde vamos planejar sua viagem?</h1>
                <p className="welcome-sub">
                  Voos nacionais, hotéis, mapa ao vivo, clima e roteiros completos pelo Brasil em
                  uma conversa simples.
                </p>
              </div>

              {renderPromptBox('Para onde vamos viajar?')}

              <div className="whisper-chips" aria-label="Sugestões rápidas de viagem">
                <button
                  type="button"
                  className="whisper-chip"
                  onClick={() =>
                    handleSendMessage(
                      'Quero planejar uma viagem para Maceió saindo de São Paulo para 2 pessoas por 5 dias'
                    )
                  }
                >
                  <Plane size={13} />
                  <span>Maceió · 5 dias · 2 pessoas</span>
                </button>
                <button
                  type="button"
                  className="whisper-chip"
                  onClick={() =>
                    handleSendMessage(
                      'Me dê 3 exemplos de viagens incríveis pelo Brasil para inspirar minhas férias'
                    )
                  }
                >
                  <Sparkles size={13} />
                  <span>3 exemplos de viagem no Brasil</span>
                </button>
                <button
                  type="button"
                  className="whisper-chip"
                  onClick={() =>
                    handleSendMessage(
                      'Quero um roteiro de casal para Gramado saindo de São Paulo por 4 dias'
                    )
                  }
                >
                  <MapPin size={13} />
                  <span>Gramado · roteiro casal</span>
                </button>
              </div>

              <div className="brazil-only-notice" role="note">
                <MapPin size={13} />
                <span>
                  <strong>Exclusivo Brasil:</strong> voos e roteiros disponíveis apenas para rotas
                  nacionais.
                </span>
              </div>
            </main>

            {renderFooter()}
          </div>
        ) : (
        /* CONVERSA CONSULTIVA COM FOTOS + MAPA DE ROTA AO VIVO + GRÁFICO DE ECONOMIA + VOOS */
        <>
          <main id="main-content" className="conversation-main" aria-live="polite">
            {messages.map((msg, msgIndex) => {
              if (msg.role === 'user') {
                return (
                  <div
                    key={msg.id}
                    ref={msg.id === lastUserMsgId ? latestUserTurnRef : undefined}
                    className="turn-user"
                  >
                    <div className="turn-user-pill">{msg.content}</div>
                  </div>
                );
              }

              const isLatestAssistantMsg =
                msgIndex === messages.length - 1 && !isAiThinking && !streamingReply;

              const visuals = (msg.visualDestinationCodes || [])
                .map((code) => getDestinationVisual(code))
                .filter((v): v is NonNullable<typeof v> => Boolean(v));

              const hasMap = Boolean(msg.routePreview);
              const hasFlights = Boolean(msg.inlineFlights && msg.inlineFlights.length > 0);

              return (
                <div key={msg.id} className="turn-ai">
                  <div style={{ marginTop: '0.1rem', flexShrink: 0 }}>
                    <ViaIALogo size={26} />
                  </div>

                  <div className="turn-ai-body">
                    {msg.scopeWarnings && msg.scopeWarnings.length > 0 && (
                      <div className="scope-lock-alert" role="alert">
                        <AlertTriangle size={16} className="scope-lock-icon" />
                        <div>
                          <div className="scope-lock-title">Somente voos e viagens no Brasil</div>
                          {msg.scopeWarnings.map((warn, wi) => (
                            <p key={wi} className="scope-lock-text">
                              {warn}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="ai-prose">{renderFormattedMarkdown(msg.content)}</p>

                    {/* Controle de leitura em voz alta (inclusão para deficiência visual e leitura assistida) */}
                    <div className="ai-message-actions">
                      <button
                        type="button"
                        className={`ai-speak-btn ${speakingMsgId === msg.id ? 'is-speaking' : ''}`}
                        onClick={() => handleToggleSpeech(msg.id, msg.content)}
                        aria-label={
                          speakingMsgId === msg.id
                            ? 'Parar leitura desta resposta em voz alta'
                            : 'Ouvir esta resposta em voz alta'
                        }
                      >
                        {speakingMsgId === msg.id ? (
                          <>
                            <Square size={12} aria-hidden="true" />
                            <span>Parar áudio</span>
                          </>
                        ) : (
                          <>
                            <Volume2 size={13} aria-hidden="true" />
                            <span>Ouvir resposta</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* 1. Galeria Editorial: SEMPRE 2 fotografias reais de cada local sugerido ou escolhido */}
                    {(visuals.length > 0 || (msg.destinationBundle?.photos && msg.destinationBundle.photos.length > 0)) && (
                      <div className="dest-visual-showcase">
                        {visuals.length > 0 ? (
                          visuals.map((v, vIdx) => (
                            <div
                              key={`${msg.id}-${v.code}`}
                              className="dest-showcase-group"
                              style={{ animationDelay: `${vIdx * 90}ms` }}
                            >
                              <div className="dest-showcase-header">
                                <div className="dest-showcase-title-wrap">
                                  <span className="dest-showcase-city">
                                    {v.city}, {v.state}
                                  </span>
                                  <span className="photo-card-iata">{v.code}</span>
                                  <span className="dest-showcase-season">{v.bestSeason}</span>
                                </div>
                                {visuals.length > 1 && (
                                  <button
                                    type="button"
                                    className="dest-showcase-cta"
                                    onClick={() =>
                                      handleSendMessage(
                                        `Quero planejar minha viagem para ${v.city} (${v.code}) saindo de São Paulo para 2 pessoas por 5 dias`
                                      )
                                    }
                                  >
                                    Planejar este destino →
                                  </button>
                                )}
                              </div>

                              <div className="photo-pair-grid">
                                {v.photos.slice(0, 2).map((photo, pIdx) => (
                                  <button
                                    key={`${msg.id}-${v.code}-photo-${pIdx}`}
                                    type="button"
                                    className="photo-card"
                                    style={{ animationDelay: `${(vIdx * 2 + pIdx) * 70}ms` }}
                                    onClick={() =>
                                      handleSendMessage(
                                        `Quero planejar minha viagem para ${v.city} (${v.code})!`
                                      )
                                    }
                                  >
                                    <img
                                      src={photo.url}
                                      alt={`${v.city}, ${v.state} — ${photo.caption}`}
                                      loading="lazy"
                                    />
                                    <div className="photo-card-scrim">
                                      <div className="photo-card-caption">{photo.caption}</div>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="photo-pair-grid">
                            {(msg.destinationBundle?.photos || []).slice(0, 2).map((photo, idx) => (
                              <a
                                key={`${msg.id}-live-photo-${idx}`}
                                href={photo.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="photo-card"
                                style={{ animationDelay: `${idx * 90}ms`, textDecoration: 'none' }}
                              >
                                <img src={photo.url} alt={photo.title} loading="lazy" />
                                <div className="photo-card-scrim">
                                  <div className="photo-card-city">
                                    <span>{photo.title}</span>
                                    {msg.destinationBundle?.destinationCode && (
                                      <span className="photo-card-iata">
                                        {msg.destinationBundle.destinationCode}
                                      </span>
                                    )}
                                  </div>
                                  <div className="photo-card-caption">{photo.subtitle}</div>
                                </div>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Carregamento sincronizado e unificado: evita mapa, voos e restaurantes aparecerem desalinhados */}
                    {msg.isLoadingDetails && (
                      <div className="trip-loading-card" role="status" aria-live="polite">
                        <div className="trip-loading-head">
                          <span className="inline-hydrating-dot" aria-hidden="true" />
                          <span>
                            {msg.loadingDetailsLabel ||
                              'Montando passagens ao vivo em R$, mapa da rota, lugares e roteiro...'}
                          </span>
                        </div>
                        <div className="trip-loading-steps">
                          <span className="trip-loading-chip">✈️ Passagens em R$</span>
                          <span className="trip-loading-chip">🗺️ Rota &amp; Restaurantes</span>
                          <span className="trip-loading-chip">📋 Hotéis &amp; Roteiro</span>
                        </div>
                        <div className="trip-skeleton-bars" aria-hidden="true">
                          <div className="trip-skeleton-bar is-wide" />
                          <div className="trip-skeleton-bar is-med" />
                        </div>
                      </div>
                    )}

                    {/* Entrega sincronizada e organizada: 1. Passagens -> 2. Mapa (Voo & Lugares) -> 3. Roteiro Completo */}
                    {!msg.isLoadingDetails && (hasFlights || Boolean(msg.liveSearchSummary) || hasMap || Boolean(msg.destinationBundle)) && (
                      <div className="trip-results-stack">
                        {/* Bloco 1: Passagens Aéreas ao Vivo + Comparativo */}
                        {(hasFlights || Boolean(msg.liveSearchSummary)) && (
                          <section className="trip-result-section" aria-label="Passagens aéreas em tempo real">
                            <div className="trip-section-label">
                              <span className="trip-section-step">1</span>
                              <span>Passagens Aéreas</span>
                            </div>

                            {hasFlights && msg.inlineFlights ? (
                              <>
                                <InlineFlightList
                                  flights={msg.inlineFlights}
                                  onSelectFlight={handleSelectOpportunity}
                                />
                                <PriceBenefitChart
                                  flights={msg.inlineFlights}
                                  onSelectFlight={handleSelectOpportunity}
                                />
                              </>
                            ) : msg.liveSearchSummary ? (
                              <LiveFlightSearchCard summary={msg.liveSearchSummary} />
                            ) : null}
                          </section>
                        )}

                        {/* Bloco 2: Mapa Interativo Unificado (Rota Aérea <-> Turismo & Restaurantes já carregados) */}
                        {msg.routePreview && (
                          <section className="trip-result-section" aria-label="Mapa da rota e lugares no destino">
                            <div className="trip-section-label">
                              <span className="trip-section-step">2</span>
                              <span>Mapa · Rota do Voo &amp; Lugares no Destino</span>
                            </div>
                            <LiveRouteMap
                              originCode={msg.routePreview.originCode}
                              destinationCodes={msg.routePreview.destinationCodes}
                              activeDestinationCode={activeMapDestByMsg[msg.id]}
                              destinationBundle={msg.destinationBundle}
                              onSelectDestination={(code) =>
                                setActiveMapDestByMsg((prev) => ({ ...prev, [msg.id]: code }))
                              }
                            />
                          </section>
                        )}

                        {/* Bloco 3: Roteiro Completo da Viagem (Hotéis, Assentos, Dia a Dia, Gastronomia, Passeios e Clima) */}
                        {msg.destinationBundle && (
                          <section className="trip-result-section" aria-label="Roteiro completo da viagem">
                            <div className="trip-section-label">
                              <span className="trip-section-step">3</span>
                              <span>Roteiro Completo · Hotéis, Restaurantes &amp; Passeios</span>
                            </div>
                            <DestinationExperienceCard
                              bundle={msg.destinationBundle}
                              airlineCode={msg.inlineFlights?.[0]?.airlineCode}
                            />
                          </section>
                        )}
                      </div>
                    )}

                    {/* Opções clicáveis de decisão antes de gerar resultados automáticos */}
                    {isLatestAssistantMsg && msg.quickReplies && msg.quickReplies.length > 0 && (
                      <div className="ai-choice-box" role="group" aria-label="Opções sugeridas pela ViaIA">
                        <span className="ai-choice-hint">
                          <Sparkles size={12} aria-hidden="true" />
                          Escolha uma opção para continuar (ou escreva abaixo):
                        </span>
                        <div className="ai-choice-pills">
                          {msg.quickReplies.map((option, optIdx) => (
                            <button
                              key={`${msg.id}-choice-${optIdx}`}
                              type="button"
                              className={`ai-choice-pill ${optIdx === 0 ? 'is-primary-choice' : ''}`}
                              onClick={() => handleSendMessage(option)}
                            >
                              <span>{option}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isAiThinking && (
              <div className="turn-ai">
                <div style={{ marginTop: '0.1rem', flexShrink: 0 }}>
                  <ViaIALogo size={26} animated />
                </div>
                <div className="turn-ai-body">
                  <ViaIAThinkingIndicator label={thinkingStage} />
                </div>
              </div>
            )}

            {streamingReply && (
              <div className="turn-ai">
                <div style={{ marginTop: '0.12rem', flexShrink: 0 }}>
                  <ViaIALogo size={26} animated />
                </div>
                <div className="turn-ai-body">
                  <p className="ai-prose">
                    {renderFormattedMarkdown(streamingReply)}
                    <span className="streaming-cursor" aria-hidden="true" />
                  </p>
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </main>

          {/* Botão flutuante opcional estilo ChatGPT/Gemini (só aparece se houver conteúdo abaixo) */}
          {showScrollBottom && (
            <button
              type="button"
              className="scroll-bottom-fab"
              onClick={() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })}
              aria-label="Ir para o final da conversa"
              title="Ir para o final da conversa"
            >
              <ArrowDown size={15} aria-hidden="true" />
              <span>Ver mais abaixo</span>
            </button>
          )}

          {/* Dock Flutuante Inferior Limpo com Respiro Generoso */}
          <div className="bottom-dock">
            {renderPromptBox('Escreva sua mensagem...')}
          </div>
        </>
      )}

        {/* Modal Apple-Sheet do Voo */}
        <OfferDetailsModal
          opportunity={selectedOpportunity}
          onClose={() => setSelectedOpportunity(null)}
          onRedirectToAirline={handleRedirectToAirline}
          onDeclareOutcome={handleDeclareOutcome}
        />

        {/* Modal de Login / Cadastro (E-mail + Senha, Google e GitHub) */}
        <AuthModal
          key={authSessionKey}
          open={authOpen}
          initialMode={authMode}
          onClose={() => {
            setAuthOpen(false);
            setPendingPlan(null);
          }}
          onAuthenticated={handleAuthenticated}
        />

        {/* Modal de Acessibilidade e Inclusão */}
        <AccessibilityModal
          open={a11yOpen}
          settings={a11ySettings}
          onChange={handleUpdateA11ySettings}
          onClose={() => setA11yOpen(false)}
        />

        {/* Modal de Alerta de Limite Atingido + Upgrade de Plano (estilo ChatGPT / Gemini) */}
        <LightDismissDialog
          open={Boolean(limitAlert)}
          onClose={() => setLimitAlert(null)}
          titleId={limitDialogTitleId}
          title={limitAlert?.headline || 'Limite do plano atingido'}
          subtitle={`Seu plano atual: ${PLAN_LABELS[currentPlan]}`}
        >
          {limitAlert && (
            <div className="limit-modal-body">
              {modalCountdown.isActive && limitAlert.reason !== 'account_blocked' && (
                <div className="limit-countdown-card" role="timer" aria-live="off">
                  <div className="limit-countdown-kicker">
                    <Clock size={14} aria-hidden="true" />
                    <span>Próxima liberação gratuita neste dispositivo/IP em</span>
                  </div>
                  <div className="limit-countdown-clock">{modalCountdown.hms}</div>
                  <div className="limit-countdown-sub">
                    Renova automaticamente em <strong>{modalCountdown.unlockTimeLabel}</strong> (regra
                    de 24 horas) — ou desbloqueie agora assinando um plano.
                  </div>
                </div>
              )}

              <p className="limit-modal-desc">{limitAlert.detail}</p>

              <div className="limit-compare-grid">
                <div className="limit-compare-card">
                  <div className="limit-compare-head">
                    <strong>ViaIA Plus</strong>
                    <span>R$ 19,90/mês</span>
                  </div>
                  <p>
                    Desbloqueio imediato: até{' '}
                    <strong>{quotaPolicy.rules.plus.dailyMessages} mensagens/dia</strong> e{' '}
                    <strong>{quotaPolicy.rules.plus.dailyFlightSearches} buscas ao vivo/dia</strong>{' '}
                    para até {quotaPolicy.rules.plus.maxPassengers} pessoas.
                  </p>
                </div>

                <div className="limit-compare-card is-pro">
                  <div className="limit-compare-head">
                    <strong>ViaIA Pro & Família</strong>
                    <span>R$ 39,90/mês</span>
                  </div>
                  <p>
                    Sem espera: até{' '}
                    <strong>{quotaPolicy.rules.pro.dailyMessages} mensagens/dia</strong> e{' '}
                    <strong>{quotaPolicy.rules.pro.dailyFlightSearches} buscas ao vivo/dia</strong>{' '}
                    para até {quotaPolicy.rules.pro.maxPassengers} viajantes.
                  </p>
                </div>
              </div>

              <div className="limit-modal-actions">
                <button
                  type="button"
                  className="btn btn-primary auth-submit-btn"
                  onClick={() => {
                    setLimitAlert(null);
                    navigateToView('plans');
                  }}
                >
                  <Crown size={15} />
                  <span>Assinar agora e continuar sem esperar</span>
                </button>
                {!user && (
                  <button
                    type="button"
                    className="btn btn-secondary auth-submit-btn"
                    onClick={() => {
                      setLimitAlert(null);
                      openAuthModal('signin');
                    }}
                  >
                    Já sou assinante · Entrar na minha conta
                  </button>
                )}
                {modalCountdown.isActive && (
                  <button
                    type="button"
                    className="btn btn-ghost auth-submit-btn"
                    onClick={() => setLimitAlert(null)}
                  >
                    Aguardar {modalCountdown.compact} para liberar grátis
                  </button>
                )}
              </div>
            </div>
          )}
        </LightDismissDialog>

        {/* Banner Discreto de Cookies LGPD */}
        <CookieBanner
          visible={showCookieBanner}
          initialPrefs={cookieConsent}
          onSave={(prefs) => {
            setCookieConsent(prefs);
            setCookieBannerForced(false);
          }}
          onOpenPrivacy={() => {
            setCookieBannerForced(false);
            navigateToView('privacy');
          }}
        />
      </div>
    </div>
  );
}

export default App;
