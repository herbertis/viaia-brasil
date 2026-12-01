import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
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
  processUserMessage,
} from './services/aiAgent';
import {
  fetchDestinationBundle,
  searchRealBrazilianFlights,
  sendChatToOrchestrator,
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
  const timersRef = useRef<number[]>([]);
  const shownImagesRef = useRef<Set<string>>(new Set());
  const lastShownRouteKeyRef = useRef<string>('');

  const hasConversation = messages.length > 0 || isAiThinking || Boolean(streamingReply);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isAiThinking, streamingReply]);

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
    shownImagesRef.current.clear();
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

  const waitForBreathingRoom = async (startedAt: number, minDurationMs = 1750) => {
    const elapsed = Date.now() - startedAt;
    if (elapsed < minDurationMs) {
      await new Promise((resolve) => window.setTimeout(resolve, minDurationMs - elapsed));
    }
  };

  const currentAccountKey = user ? user.email.toLowerCase() : GUEST_USAGE_KEY;
  const currentPlan: PlanId = user?.plan || 'free';
  const isAccountBlocked = user?.status === 'blocked';
  void usageTick;

  const messageQuota = checkAccountQuota({
    accountKey: currentAccountKey,
    plan: currentPlan,
    isBlocked: isAccountBlocked,
    action: 'message',
    policy: quotaPolicy,
  });

  const flightQuota = checkAccountQuota({
    accountKey: currentAccountKey,
    plan: currentPlan,
    isBlocked: isAccountBlocked,
    action: 'flight',
    policy: quotaPolicy,
  });

  const handleSendMessage = async (customText?: string) => {
    if (isAiThinking || streamingReply) return;

    const textToSend = (customText ?? inputText).trim();
    if (!textToSend) return;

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

    incrementAccountUsage(currentAccountKey, 'message');
    setUsageTick((t) => t + 1);

    if (!hasStartedAlert) {
      setHasStartedAlert(true);
      recordTelemetryEvent(userId, 'alert_started', { initialPrompt: textToSend.slice(0, 60) });
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    };

    const historyPayload = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-6)
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    if (!customText) {
      setInputText('');
    }

    const turnStartedAt = Date.now();
    setIsAiThinking(true);
    setThinkingStage('Planejando sua viagem');

    // Trava imediata no cliente para qualquer destino/voo internacional (somente Brasil)
    const intlLocalCheck = detectInternationalTravelIntent(textToSend);
    const agentResult = intlLocalCheck.isInternational
      ? {
          ...processUserMessage(textToSend, criteria),
          aiMeta: {
            provider: 'local_nlu' as const,
            providerLabel: 'Trava Brasil · ViaIA',
            model: 'scope-guard-br',
            latencyMs: 10,
            isRealAI: false,
          },
        }
      : await sendChatToOrchestrator({
          message: textToSend,
          currentCriteria: criteria,
          history: historyPayload,
        });

    const nextCriteria = agentResult.updatedCriteria;
    setCriteria(nextCriteria);

    const isInternationalBlocked =
      detectInternationalTravelIntent(textToSend).isInternational ||
      (agentResult.scopeWarnings || []).some((w) => /internaciona/i.test(w));

    // 1. Fotos editoriais inéditas (nunca dispara fotos/mapa/voos quando bloqueado por rota internacional)
    const visuals = isInternationalBlocked
      ? []
      : detectVisualDestinations(
          agentResult.assistantReply,
          nextCriteria,
          shownImagesRef.current
        );
    for (const v of visuals) {
      shownImagesRef.current.add(v.image);
    }
    const visualCodes = visuals.map((v) => v.code);

    // 2. Planejamento consultivo inteligente (TRAVADO quando for rota internacional!)
    const lowerSent = textToSend
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const explicitFlightAsk = /\b(ver voos|mostre os voos|mostrar voos|buscar voos|ver passagens|quanto custa)\b/.test(
      lowerSent
    );
    const planComplete = hasCorePlanningDetails(nextCriteria) || agentResult.isReadyForSummary;
    const shouldFetchFlights = !isInternationalBlocked && (planComplete || explicitFlightAsk);

    let foundFlights: FlightOpportunity[] | undefined;
    let liveSearchSummary: ChatMessage['liveSearchSummary'];
    let routePreview: { originCode: string; destinationCodes: string[] } | undefined;
    let destinationBundle: ChatMessage['destinationBundle'];

    if (shouldFetchFlights) {
      const flightQuotaCheck = checkAccountQuota({
        accountKey: currentAccountKey,
        plan: currentPlan,
        isBlocked: isAccountBlocked,
        action: 'flight',
        policy: quotaPolicy,
      });

      if (!flightQuotaCheck.allowed) {
        setLimitAlert(flightQuotaCheck);
      } else {
        incrementAccountUsage(currentAccountKey, 'flight');
        setUsageTick((t) => t + 1);
        setThinkingStage('Organizando roteiro e melhores opções');
        const criteriaForSearch = buildSearchableCriteria({
          ...nextCriteria,
          destinations:
            nextCriteria.destinations || (visualCodes.length > 0 ? visualCodes : 'ALL'),
        });
        const searchRes = await searchRealBrazilianFlights({
          criteria: criteriaForSearch,
          maxResults: 4,
          skipAiEnrichment: true,
        });
        foundFlights = searchRes.opportunities;
        liveSearchSummary = searchRes.liveSearchSummary;

        const primaryFlight = foundFlights[0];
        if (primaryFlight) {
          const fetchedBundle = await fetchDestinationBundle({
            destinationCode: primaryFlight.destinationCode,
            checkInIso: primaryFlight.departureDateIso,
            checkOutIso: primaryFlight.returnDateIso,
            nights: primaryFlight.stayDays,
            passengers: primaryFlight.passengers,
            bestFlightPerPerson: primaryFlight.pricePerPerson,
          });
          if (fetchedBundle) {
            destinationBundle = fetchedBundle;
          }
        } else if (liveSearchSummary) {
          const fetchedBundle = await fetchDestinationBundle({
            destinationCode: liveSearchSummary.destinationCode,
            checkInIso: liveSearchSummary.departureDateIso,
            checkOutIso: liveSearchSummary.returnDateIso,
            nights: liveSearchSummary.stayDays,
            passengers: liveSearchSummary.passengers,
            bestFlightPerPerson: 0,
          });
          if (fetchedBundle) {
            destinationBundle = fetchedBundle;
          }
        }

        const routeDests =
          foundFlights.length > 0
            ? Array.from(new Set(foundFlights.map((f) => f.destinationCode)))
            : liveSearchSummary
              ? [liveSearchSummary.destinationCode]
              : [];
        const originCode = criteriaForSearch.origin || 'GRU_CGH';
        const routeKey = `${originCode}:${routeDests.join(',')}`;
        if (routeDests.length > 0 && routeKey !== lastShownRouteKeyRef.current) {
          lastShownRouteKeyRef.current = routeKey;
          routePreview = { originCode, destinationCodes: routeDests };
        }

        recordTelemetryEvent(userId, 'alert_config_completed');
        recordTelemetryEvent(userId, 'alert_activated', {
          origin: originCode,
          opportunitiesFound: foundFlights.length,
        });
        if (foundFlights.length > 0) {
          registerUserReceivedOpportunities(userId);
        }
      }
    } else if (
      !isInternationalBlocked &&
      nextCriteria.origin &&
      (nextCriteria.destinations === 'ALL' ||
        (Array.isArray(nextCriteria.destinations) && nextCriteria.destinations.length > 0))
    ) {
      // Se já temos origem + destino durante o planejamento, já mostra o mapa ao vivo da rota!
      const destList =
        nextCriteria.destinations === 'ALL'
          ? ['GIG', 'FLN', 'BSB']
          : nextCriteria.destinations;
      const routeKey = `${nextCriteria.origin}:${destList.join(',')}`;
      if (routeKey !== lastShownRouteKeyRef.current) {
        lastShownRouteKeyRef.current = routeKey;
        routePreview = { originCode: nextCriteria.origin, destinationCodes: destList };
      }
    }

    // Respiro natural antes de iniciar a resposta (evita aparecer instantaneamente seco)
    await waitForBreathingRoom(turnStartedAt, 1850);
    setIsAiThinking(false);

    // Streaming suave e cadenciado (ritmo confortável de leitura)
    const words = agentResult.assistantReply.split(' ');
    let idx = 0;
    setStreamingReply(words[0] || '');

    const step = Math.max(1, Math.ceil(words.length / 46));
    const interval = window.setInterval(() => {
      idx += step;
      if (idx >= words.length) {
        window.clearInterval(interval);
        setStreamingReply(null);

        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          content: agentResult.assistantReply,
          timestamp: new Date().toLocaleTimeString('pt-BR', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          visualDestinationCodes: visualCodes,
          routePreview,
          inlineFlights: foundFlights,
          liveSearchSummary,
          destinationBundle,
          scopeWarnings: agentResult.scopeWarnings,
          quickReplies: agentResult.quickReplies,
        };
        setMessages((prev) => [...prev, aiMsg]);
        if (a11ySettings.autoReadAloud) {
          setSpeakingMsgId(aiMsg.id);
          speakPortuguese(aiMsg.content, () => setSpeakingMsgId(null));
        }
      } else {
        setStreamingReply(words.slice(0, idx + 1).join(' '));
      }
    }, 46);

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
              <Lock size={16} aria-hidden="true" />
              <div>
                <strong>{messageQuota.headline}</strong>
                <span>{messageQuota.detail}</span>
              </div>
            </div>
            <div className="quota-blocked-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => navigateToView('plans')}
              >
                <Crown size={14} aria-hidden="true" />
                <span>Conhecer Planos ViaIA</span>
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
          (currentPlan === 'free' && (messageQuota.used > 0 || !flightQuota.allowed)) && (
            <div
              className={`quota-whisper-bar ${messageQuota.isNearLimit || !flightQuota.allowed ? 'is-warning' : ''}`}
              role="status"
            >
              <span>
                <Sparkles size={12} aria-hidden="true" />
                {!flightQuota.allowed
                  ? `Buscas de voos ao vivo esgotadas no Grátis (${flightQuota.used}/${flightQuota.limit})`
                  : `Plano Grátis: ${messageQuota.remaining} de ${messageQuota.limit} mensagens restantes hoje`}
              </span>
              <button
                type="button"
                className="quota-upgrade-link"
                onClick={() => navigateToView('plans')}
              >
                Fazer upgrade
              </button>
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
                  ? 'Limite do plano Grátis atingido — escolha o ViaIA Plus ou Pro para continuar...'
                  : isListening
                    ? 'Ouvindo sua voz em português...'
                    : placeholder
              }
              value={inputText}
              disabled={isLocked || isAiThinking || Boolean(streamingReply)}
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
              onPolicyChanged={(nextPolicy) => setQuotaPolicy(nextPolicy)}
              onUsageChanged={() => setUsageTick((t) => t + 1)}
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

              {renderPromptBox('Ex: Quero viajar de São Paulo para Florianópolis por 5 dias...')}

              <div className="whisper-chips" aria-label="Sugestões rápidas de viagem">
                <button
                  type="button"
                  className="whisper-chip"
                  onClick={() =>
                    handleSendMessage(
                      'Quero viajar de São Paulo para o Rio de Janeiro por 4 dias para 2 pessoas'
                    )
                  }
                >
                  <Plane size={13} />
                  <span>Rio de Janeiro · 4 dias</span>
                </button>
                <button
                  type="button"
                  className="whisper-chip"
                  onClick={() =>
                    handleSendMessage('Quero ir de Belo Horizonte para Maceió por 5 dias')
                  }
                >
                  <MapPin size={13} />
                  <span>Maceió · praias e hotéis</span>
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
                  <Plane size={13} />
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
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="turn-user">
                    <div className="turn-user-pill">{msg.content}</div>
                  </div>
                );
              }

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

                    {/* 1. Fotografias reais do destino (editoriais + Wikimedia ao vivo para TODAS as 74 cidades!) */}
                    {(visuals.length > 0 || (msg.destinationBundle?.photos && msg.destinationBundle.photos.length > 0)) && (
                      <div className="photo-gallery">
                        {visuals.length > 0
                          ? visuals.map((v, idx) => (
                              <button
                                key={`${msg.id}-${v.code}`}
                                type="button"
                                className="photo-card"
                                style={{ animationDelay: `${idx * 90}ms` }}
                                onClick={() =>
                                  handleSendMessage(
                                    `Quero planejar minha viagem para ${v.city} (${v.code})!`
                                  )
                                }
                              >
                                <img src={v.image} alt={`${v.city}, ${v.state}`} loading="lazy" />
                                <div className="photo-card-scrim">
                                  <div className="photo-card-city">
                                    <span>
                                      {v.city}, {v.state}
                                    </span>
                                    <span className="photo-card-iata">{v.code}</span>
                                  </div>
                                  <div className="photo-card-caption">{v.subtitle}</div>
                                </div>
                              </button>
                            ))
                          : (msg.destinationBundle?.photos || []).map((photo, idx) => (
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

                    {/* 2. Bento Visual: Mapa de Rota Ao Vivo + Gráfico de Economia */}
                    {(hasMap || hasFlights) && (
                      <div className={`insights-bento ${hasMap && hasFlights ? 'is-two-col' : ''}`}>
                        {msg.routePreview && (
                          <LiveRouteMap
                            originCode={msg.routePreview.originCode}
                            destinationCodes={msg.routePreview.destinationCodes}
                            activeDestinationCode={activeMapDestByMsg[msg.id]}
                            destinationBundle={msg.destinationBundle}
                            onSelectDestination={(code) =>
                              setActiveMapDestByMsg((prev) => ({ ...prev, [msg.id]: code }))
                            }
                          />
                        )}

                        {hasFlights && msg.inlineFlights && (
                          <PriceBenefitChart
                            flights={msg.inlineFlights}
                            onSelectFlight={handleSelectOpportunity}
                          />
                        )}
                      </div>
                    )}

                    {/* 3. Bilhetes Aéreos Reais Ao Vivo OU Busca Direta em Tempo Real (ZERO fakes, ZERO pedido de API) */}
                    {hasFlights && msg.inlineFlights ? (
                      <InlineFlightList
                        flights={msg.inlineFlights}
                        onSelectFlight={handleSelectOpportunity}
                      />
                    ) : msg.liveSearchSummary ? (
                      <LiveFlightSearchCard summary={msg.liveSearchSummary} />
                    ) : null}

                    {/* 4. Estúdio Interativo da Viagem: Voo + Hotel, Assentos, Gastos, Restaurantes/Bares, Passeios, Clima e Segurança */}
                    {msg.destinationBundle && (
                      <DestinationExperienceCard
                        bundle={msg.destinationBundle}
                        airlineCode={msg.inlineFlights?.[0]?.airlineCode}
                      />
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

          {/* Dock Flutuante Inferior Limpo com Respiro Generoso */}
          <div className="bottom-dock">
            {renderPromptBox('Responda por texto ou toque no microfone para falar...')}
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
              <p className="limit-modal-desc">{limitAlert.detail}</p>

              <div className="limit-compare-grid">
                <div className="limit-compare-card">
                  <div className="limit-compare-head">
                    <strong>ViaIA Plus</strong>
                    <span>R$ 19,90/mês</span>
                  </div>
                  <p>
                    Até <strong>{quotaPolicy.rules.plus.dailyMessages} mensagens/dia</strong> e{' '}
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
                    Até <strong>{quotaPolicy.rules.pro.dailyMessages} mensagens/dia</strong> e{' '}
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
                  <span>Ver Planos e Fazer Upgrade</span>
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
                    Já tenho conta assinante · Entrar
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
