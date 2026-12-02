import type {
  AIProviderId,
  DestinationCompleteBundle,
  FlightOpportunity,
  IntegrationsPublicStatus,
  IntegrationTestResult,
  LiveFlightSearchSummary,
  TravelCriteria,
} from '../types/viaia.ts';
import type { PlanId } from './accountService.ts';
import type { QuotaCheckResult, QuotaPolicy } from './quotaService.ts';
import {
  detectNextQuestionTopic,
  processUserMessage,
  type AgentTurnResponse,
} from './aiAgent.ts';

export interface AIChatApiResponse extends AgentTurnResponse {
  aiMeta: {
    provider: AIProviderId;
    providerLabel: string;
    model: string;
    latencyMs: number;
    isRealAI: boolean;
  };
}

export interface FlightSearchApiResponse {
  opportunities: FlightOpportunity[];
  liveSearchSummary?: LiveFlightSearchSummary;
  sourcesUsed: string[];
  isLive: boolean;
  aiAnalyzedBy?: string;
  totalCandidatesChecked: number;
  cached: boolean;
  warnings: string[];
}

export async function fetchIntegrationsStatus(): Promise<IntegrationsPublicStatus | null> {
  try {
    const resp = await fetch('/api/integrations');
    if (!resp.ok) return null;
    return (await resp.json()) as IntegrationsPublicStatus;
  } catch {
    return null;
  }
}

export async function saveIntegrationsConfig(
  payload: Record<string, string>
): Promise<{ ok: boolean; status?: IntegrationsPublicStatus; error?: string }> {
  try {
    const resp = await fetch('/api/integrations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      status?: IntegrationsPublicStatus;
      error?: string;
    };
    return {
      ok: Boolean(resp.ok && data.ok),
      status: data.status,
      error: data.error,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Backend indisponível.',
    };
  }
}

export async function runIntegrationsTest(): Promise<{
  ok: boolean;
  results: IntegrationTestResult[];
  status?: IntegrationsPublicStatus;
}> {
  try {
    const resp = await fetch('/api/integrations/test', { method: 'POST' });
    if (!resp.ok) return { ok: false, results: [] };
    return (await resp.json()) as {
      ok: boolean;
      results: IntegrationTestResult[];
      status?: IntegrationsPublicStatus;
    };
  } catch {
    return { ok: false, results: [] };
  }
}

export async function sendChatToOrchestrator(params: {
  message: string;
  currentCriteria: TravelCriteria;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<AIChatApiResponse> {
  const t0 = performance.now();
  try {
    const resp = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (resp.ok) {
      return (await resp.json()) as AIChatApiResponse;
    }
  } catch {
    // Fallback local se o backend não estiver rodando
  }

  const lastTopic = detectNextQuestionTopic(params.currentCriteria);
  const local = processUserMessage(params.message, params.currentCriteria, lastTopic);
  return {
    ...local,
    aiMeta: {
      provider: 'local_nlu',
      providerLabel: 'Motor NLU Local',
      model: 'offline-fallback',
      latencyMs: Math.round(performance.now() - t0),
      isRealAI: false,
    },
  };
}

export async function searchRealBrazilianFlights(params: {
  criteria: TravelCriteria;
  excludedOpportunityIds?: string[];
  forceRefresh?: boolean;
  maxResults?: number;
  skipAiEnrichment?: boolean;
}): Promise<FlightSearchApiResponse> {
  try {
    const resp = await fetch('/api/flights/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (resp.ok) {
      return (await resp.json()) as FlightSearchApiResponse;
    }
  } catch {
    // Fallback local se backend indisponível
  }

  return {
    opportunities: [],
    sourcesUsed: [],
    isLive: false,
    totalCandidatesChecked: 0,
    cached: false,
    warnings: ['Não foi possível consultar as APIs de voos em tempo real neste momento.'],
  };
}

export async function fetchDestinationBundle(params: {
  destinationCode: string;
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  passengers: number;
  bestFlightPerPerson?: number;
}): Promise<DestinationCompleteBundle | null> {
  try {
    const resp = await fetch('/api/destination/bundle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as DestinationCompleteBundle;
  } catch {
    return null;
  }
}

// ============================================================================
// CONTROLE GLOBAL DE COTAS & DISPOSITIVOS POR IP (CLOUDFLARE KV)
// ============================================================================

export interface ServerIpDeviceRecord {
  ip: string;
  dateKey: string;
  messagesUsed: number;
  flightSearchesUsed: number;
  limitReachedAt?: string | null;
  resetAt?: string | null;
  totalVisits: number;
  plan: PlanId;
  userEmail: string | null;
  userName: string | null;
  deviceLabel: string;
  locationLabel: string;
  isBlocked: boolean;
  isUnlimitedOverride: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface ServerIpQuotaSnapshot {
  ip: string;
  record: ServerIpDeviceRecord;
  policy: QuotaPolicy;
  messageQuota: QuotaCheckResult;
  flightQuota: QuotaCheckResult;
}

export interface AdminIpListResponse {
  currentIp: string;
  dateKey: string;
  storageMode: 'cloudflare_kv' | 'local_store';
  policy: QuotaPolicy;
  devices: ServerIpDeviceRecord[];
  stats: {
    totalDevices: number;
    guestFreeDevices: number;
    loggedDevices: number;
    blockedCount: number;
    atLimitCount: number;
    vipCount: number;
    totalMessagesToday: number;
    totalFlightsToday: number;
  };
  ok?: boolean;
  message?: string;
}

export type AdminIpActionType =
  | 'reset'
  | 'block'
  | 'unblock'
  | 'simulate_limit'
  | 'toggle_vip'
  | 'remove'
  | 'reset_all';

export const CORPORATE_ADMIN_API_KEY = 'viaia-grupo03-admin-1e1efea5';

export async function fetchServerQuotaStatus(params: {
  plan?: PlanId;
  email?: string | null;
  name?: string | null;
  isAccountBlocked?: boolean;
  recordVisit?: boolean;
}): Promise<ServerIpQuotaSnapshot | null> {
  try {
    const resp = await fetch('/api/quota/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as ServerIpQuotaSnapshot;
  } catch {
    return null;
  }
}

export async function consumeServerQuota(params: {
  action: 'message' | 'flight';
  plan?: PlanId;
  email?: string | null;
  name?: string | null;
  isAccountBlocked?: boolean;
}): Promise<{
  allowed: boolean;
  check: QuotaCheckResult;
  snapshot: ServerIpQuotaSnapshot;
} | null> {
  try {
    const resp = await fetch('/api/quota/consume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as {
      allowed: boolean;
      check: QuotaCheckResult;
      snapshot: ServerIpQuotaSnapshot;
    };
  } catch {
    return null;
  }
}

export async function fetchAdminIpDevices(): Promise<AdminIpListResponse | null> {
  try {
    const resp = await fetch('/api/admin/ips', {
      headers: { 'x-viaia-admin-key': CORPORATE_ADMIN_API_KEY },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as AdminIpListResponse;
  } catch {
    return null;
  }
}

export async function runAdminIpActionApi(params: {
  ip?: string;
  action: AdminIpActionType;
}): Promise<AdminIpListResponse | null> {
  try {
    const resp = await fetch('/api/admin/ips/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-viaia-admin-key': CORPORATE_ADMIN_API_KEY,
      },
      body: JSON.stringify(params),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as AdminIpListResponse;
  } catch {
    return null;
  }
}

export async function saveAdminGlobalPolicyApi(policy: QuotaPolicy): Promise<QuotaPolicy | null> {
  try {
    const resp = await fetch('/api/admin/policy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-viaia-admin-key': CORPORATE_ADMIN_API_KEY,
      },
      body: JSON.stringify({ policy }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { policy?: QuotaPolicy };
    return data.policy || null;
  } catch {
    return null;
  }
}
