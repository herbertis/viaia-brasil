import type {
  TelemetryEvent,
  TelemetryEventType,
  ValidationMetricsSummary,
} from '../types/viaia.ts';

const STORAGE_KEY_EVENTS = 'viaia_poc_telemetry_events_v1';
const STORAGE_KEY_USERS_WITH_OPP = 'viaia_poc_users_with_opp_v1';

const ALL_EVENT_TYPES: TelemetryEventType[] = [
  'alert_started',
  'alert_config_completed',
  'alert_activated',
  'alert_sent',
  'alert_opened',
  'offer_viewed',
  'offer_click_buy',
  'offer_redirect',
  'purchase_declared',
  'offer_irrelevant',
];

function createEmptyTelemetryState(): { events: TelemetryEvent[]; usersWithOpp: string[] } {
  return {
    events: [],
    usersWithOpp: [],
  };
}

export function loadTelemetryState(): { events: TelemetryEvent[]; usersWithOpp: string[] } {
  try {
    const rawEvents = localStorage.getItem(STORAGE_KEY_EVENTS);
    const rawUsers = localStorage.getItem(STORAGE_KEY_USERS_WITH_OPP);
    if (!rawEvents) {
      return createEmptyTelemetryState();
    }
    const parsedEvents = JSON.parse(rawEvents) as TelemetryEvent[];
    // Limpar automaticamente eventuais registros seed antigos do localStorage
    const realEvents = parsedEvents.filter((e) => !String(e.id).startsWith('seed-'));
    const parsedUsers = rawUsers ? (JSON.parse(rawUsers) as string[]) : [];
    const realUsers = parsedUsers.filter((u) => !u.startsWith('viajante-sp-'));
    return {
      events: realEvents,
      usersWithOpp: realUsers,
    };
  } catch {
    return createEmptyTelemetryState();
  }
}

export function recordTelemetryEvent(
  userId: string,
  eventType: TelemetryEventType,
  metadata?: Record<string, string | number | boolean>
): TelemetryEvent {
  const state = loadTelemetryState();
  const newEvent: TelemetryEvent = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId,
    eventType,
    metadata,
    timestamp: new Date().toISOString(),
  };

  const updatedEvents = [newEvent, ...state.events];
  try {
    localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(updatedEvents));
  } catch {
    // ignore storage errors
  }

  // Enviar de forma assíncrona ao servidor backend da POC quando disponível
  fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(newEvent),
  }).catch(() => { });

  return newEvent;
}

export function registerUserReceivedOpportunities(userId: string): void {
  const state = loadTelemetryState();
  if (!state.usersWithOpp.includes(userId)) {
    const updated = [...state.usersWithOpp, userId];
    try {
      localStorage.setItem(STORAGE_KEY_USERS_WITH_OPP, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }
}

export function resetTelemetryToSeed(): ValidationMetricsSummary {
  const empty = createEmptyTelemetryState();
  try {
    localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(empty.events));
    localStorage.setItem(STORAGE_KEY_USERS_WITH_OPP, JSON.stringify(empty.usersWithOpp));
  } catch {
    // ignore
  }
  return computeValidationMetrics();
}

export function computeValidationMetrics(): ValidationMetricsSummary {
  const { events, usersWithOpp } = loadTelemetryState();

  const uniqueUsersAll = new Set<string>();
  const uniqueUsersByEvent: Record<TelemetryEventType, Set<string>> = {
    alert_started: new Set(),
    alert_config_completed: new Set(),
    alert_activated: new Set(),
    alert_sent: new Set(),
    alert_opened: new Set(),
    offer_viewed: new Set(),
    offer_click_buy: new Set(),
    offer_redirect: new Set(),
    purchase_declared: new Set(),
    offer_irrelevant: new Set(),
  };

  const rawEventCounts: Record<TelemetryEventType, number> = {
    alert_started: 0,
    alert_config_completed: 0,
    alert_activated: 0,
    alert_sent: 0,
    alert_opened: 0,
    offer_viewed: 0,
    offer_click_buy: 0,
    offer_redirect: 0,
    purchase_declared: 0,
    offer_irrelevant: 0,
  };

  const irrelevantReasonsBreakdown: Record<string, number> = {};

  for (const evt of events) {
    uniqueUsersAll.add(evt.userId);
    if (uniqueUsersByEvent[evt.eventType]) {
      uniqueUsersByEvent[evt.eventType].add(evt.userId);
      rawEventCounts[evt.eventType] += 1;
    }
    if (evt.eventType === 'offer_irrelevant' && evt.metadata?.reason) {
      const r = String(evt.metadata.reason);
      irrelevantReasonsBreakdown[r] = (irrelevantReasonsBreakdown[r] || 0) + 1;
    }
  }

  const countsByUser = {} as Record<TelemetryEventType, number>;
  for (const t of ALL_EVENT_TYPES) {
    countsByUser[t] = uniqueUsersByEvent[t].size;
  }

  // Garantir que todo usuário que teve alert_sent ou offer_viewed conte como usuário que recebeu oportunidade
  const usersWithOpportunitiesSet = new Set<string>(usersWithOpp);
  for (const u of uniqueUsersByEvent.alert_sent) usersWithOpportunitiesSet.add(u);
  for (const u of uniqueUsersByEvent.alert_activated) usersWithOpportunitiesSet.add(u);
  const usersWithOpportunitiesCount = usersWithOpportunitiesSet.size;

  const pct = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 100) : 0);

  return {
    totalUniqueUsers: uniqueUsersAll.size,
    countsByUser,
    rawEventCounts,
    usersWithOpportunities: usersWithOpportunitiesCount,
    rates: {
      alertCompletionRate: {
        value: pct(countsByUser.alert_activated, countsByUser.alert_started),
        numerator: countsByUser.alert_activated,
        denominator: countsByUser.alert_started,
        formula: 'Usuários únicos que ativaram o alerta / Usuários únicos que iniciaram a criação',
      },
      alertOpenRate: {
        value: pct(countsByUser.alert_opened, countsByUser.alert_sent),
        numerator: countsByUser.alert_opened,
        denominator: countsByUser.alert_sent,
        formula: 'Usuários únicos que abriram o e-mail simulado / Usuários únicos com alerta enviado',
      },
      offerViewRate: {
        value: pct(countsByUser.offer_viewed, usersWithOpportunitiesCount),
        numerator: countsByUser.offer_viewed,
        denominator: usersWithOpportunitiesCount,
        formula: 'Usuários únicos que visualizaram detalhes de oferta / Usuários únicos que receberam oportunidades',
      },
      coreBuyClickRate: {
        value: pct(countsByUser.offer_click_buy, usersWithOpportunitiesCount),
        numerator: countsByUser.offer_click_buy,
        denominator: usersWithOpportunitiesCount,
        formula: 'MÉTRICA CENTRAL: Usuários únicos que clicaram em "Ver e comprar" / Usuários únicos que receberam oportunidades',
      },
      declaredPurchaseRate: {
        value: pct(countsByUser.purchase_declared, countsByUser.offer_redirect),
        numerator: countsByUser.purchase_declared,
        denominator: countsByUser.offer_redirect,
        formula: 'Usuários únicos que declararam compra / Usuários únicos redirecionados para companhia aérea',
      },
      irrelevantOfferRate: {
        value: pct(countsByUser.offer_irrelevant, usersWithOpportunitiesCount),
        numerator: countsByUser.offer_irrelevant,
        denominator: usersWithOpportunitiesCount,
        formula: 'Usuários únicos que marcaram oferta como irrelevante / Usuários únicos que receberam oportunidades',
      },
    },
    irrelevantReasonsBreakdown,
    recentEvents: events.slice(0, 25),
  };
}
