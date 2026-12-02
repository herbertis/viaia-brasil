import type { PlanId } from './accountService.ts';

export interface PlanLimitRule {
  dailyMessages: number;
  dailyFlightSearches: number;
  maxPassengers: number;
  tierNote: string;
}

export interface QuotaPolicy {
  enforceFreeBlock: boolean;
  rules: Record<PlanId, PlanLimitRule>;
}

export interface DailyUsageRecord {
  dateKey: string;
  messagesUsed: number;
  flightSearchesUsed: number;
  limitReachedAt?: string | null;
  resetAt?: string | null;
  updatedAt: string;
}

export type QuotaBlockReason =
  | 'account_blocked'
  | 'free_messages_limit'
  | 'free_flights_limit'
  | 'plan_messages_limit'
  | 'plan_flights_limit';

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: QuotaBlockReason;
  used: number;
  limit: number;
  remaining: number;
  isNearLimit: boolean;
  plan: PlanId;
  resetAt?: string | null;
  retryAfterSeconds?: number;
  headline?: string;
  detail?: string;
}

export const COOLDOWN_24H_MS = 24 * 60 * 60 * 1000;

export function formatCountdownClock(resetAtIso?: string | null, nowMs = Date.now()): {
  isActive: boolean;
  remainingMs: number;
  hms: string;
  compact: string;
  unlockTimeLabel: string;
} {
  if (!resetAtIso) {
    return { isActive: false, remainingMs: 0, hms: '00:00:00', compact: '0m', unlockTimeLabel: '' };
  }
  const targetMs = new Date(resetAtIso).getTime();
  if (!Number.isFinite(targetMs)) {
    return { isActive: false, remainingMs: 0, hms: '00:00:00', compact: '0m', unlockTimeLabel: '' };
  }
  const remainingMs = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const hms = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const compact = hours > 0 ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m ${String(seconds).padStart(2, '0')}s`;

  let unlockTimeLabel = '';
  try {
    unlockTimeLabel = new Date(targetMs).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    unlockTimeLabel = resetAtIso;
  }

  return {
    isActive: remainingMs > 0,
    remainingMs,
    hms,
    compact,
    unlockTimeLabel,
  };
}

const POLICY_STORAGE_KEY = 'viaia_quota_policy_v1';
const USAGE_STORAGE_KEY = 'viaia_daily_usage_v1';

export const GUEST_USAGE_KEY = 'visitante@local';

export const DEFAULT_QUOTA_POLICY: QuotaPolicy = {
  enforceFreeBlock: true,
  rules: {
    free: {
      dailyMessages: 5,
      dailyFlightSearches: 2,
      maxPassengers: 2,
      tierNote: 'Cota diária reduzida para preservar IAs e APIs gratuitas',
    },
    plus: {
      dailyMessages: 40,
      dailyFlightSearches: 15,
      maxPassengers: 4,
      tierNote: 'Uso ampliado diário + alertas de queda de preço no Brasil',
    },
    pro: {
      dailyMessages: 150,
      dailyFlightSearches: 50,
      maxPassengers: 6,
      tierNote: 'Capacidade máxima para famílias, grupos e múltiplos destinos',
    },
  },
};

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadQuotaPolicy(): QuotaPolicy {
  try {
    const raw = localStorage.getItem(POLICY_STORAGE_KEY);
    if (!raw) return DEFAULT_QUOTA_POLICY;
    const parsed = JSON.parse(raw) as Partial<QuotaPolicy>;
    return {
      enforceFreeBlock:
        typeof parsed.enforceFreeBlock === 'boolean'
          ? parsed.enforceFreeBlock
          : DEFAULT_QUOTA_POLICY.enforceFreeBlock,
      rules: {
        free: {
          ...DEFAULT_QUOTA_POLICY.rules.free,
          ...(parsed.rules?.free || {}),
        },
        plus: {
          ...DEFAULT_QUOTA_POLICY.rules.plus,
          ...(parsed.rules?.plus || {}),
        },
        pro: {
          ...DEFAULT_QUOTA_POLICY.rules.pro,
          ...(parsed.rules?.pro || {}),
        },
      },
    };
  } catch {
    return DEFAULT_QUOTA_POLICY;
  }
}

export function saveQuotaPolicy(policy: QuotaPolicy): QuotaPolicy {
  const sanitized: QuotaPolicy = {
    enforceFreeBlock: Boolean(policy.enforceFreeBlock),
    rules: {
      free: {
        ...policy.rules.free,
        dailyMessages: Math.max(1, Math.min(500, Math.round(policy.rules.free.dailyMessages))),
        dailyFlightSearches: Math.max(
          1,
          Math.min(200, Math.round(policy.rules.free.dailyFlightSearches))
        ),
        maxPassengers: Math.max(1, Math.min(9, Math.round(policy.rules.free.maxPassengers))),
      },
      plus: {
        ...policy.rules.plus,
        dailyMessages: Math.max(5, Math.min(1000, Math.round(policy.rules.plus.dailyMessages))),
        dailyFlightSearches: Math.max(
          2,
          Math.min(500, Math.round(policy.rules.plus.dailyFlightSearches))
        ),
        maxPassengers: Math.max(1, Math.min(9, Math.round(policy.rules.plus.maxPassengers))),
      },
      pro: {
        ...policy.rules.pro,
        dailyMessages: Math.max(10, Math.min(5000, Math.round(policy.rules.pro.dailyMessages))),
        dailyFlightSearches: Math.max(
          5,
          Math.min(1000, Math.round(policy.rules.pro.dailyFlightSearches))
        ),
        maxPassengers: Math.max(1, Math.min(12, Math.round(policy.rules.pro.maxPassengers))),
      },
    },
  };
  try {
    localStorage.setItem(POLICY_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
  return sanitized;
}

export function resetDefaultQuotaPolicy(): QuotaPolicy {
  return saveQuotaPolicy(DEFAULT_QUOTA_POLICY);
}

function readAllUsageMap(): Record<string, DailyUsageRecord> {
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllUsageMap(map: Record<string, DailyUsageRecord>): void {
  try {
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function getUsageForAccount(accountKey: string): DailyUsageRecord {
  const key = accountKey.trim().toLowerCase() || GUEST_USAGE_KEY;
  const today = getTodayDateKey();
  const map = readAllUsageMap();
  const existing = map[key];
  if (!existing) {
    return {
      dateKey: today,
      messagesUsed: 0,
      flightSearchesUsed: 0,
      limitReachedAt: null,
      resetAt: null,
      updatedAt: new Date().toISOString(),
    };
  }
  // Regra de 24h corridas: se há trava ativa, mantém até resetAt expirar (mesmo virando meia-noite!)
  if (existing.resetAt) {
    const resetMs = new Date(existing.resetAt).getTime();
    if (Number.isFinite(resetMs) && Date.now() < resetMs) {
      return existing;
    }
    // Passaram-se as 24h: libera automaticamente!
    const unlocked: DailyUsageRecord = {
      dateKey: today,
      messagesUsed: 0,
      flightSearchesUsed: 0,
      limitReachedAt: null,
      resetAt: null,
      updatedAt: new Date().toISOString(),
    };
    map[key] = unlocked;
    writeAllUsageMap(map);
    return unlocked;
  }
  if (existing.dateKey !== today) {
    return {
      dateKey: today,
      messagesUsed: 0,
      flightSearchesUsed: 0,
      limitReachedAt: null,
      resetAt: null,
      updatedAt: new Date().toISOString(),
    };
  }
  return existing;
}

export function getAllTodayUsageMap(): Record<string, DailyUsageRecord> {
  const today = getTodayDateKey();
  const raw = readAllUsageMap();
  const filtered: Record<string, DailyUsageRecord> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!v) continue;
    const stillLocked = Boolean(v.resetAt && Date.now() < new Date(v.resetAt).getTime());
    if (v.dateKey === today || stillLocked) {
      filtered[k] = v;
    }
  }
  return filtered;
}

export function incrementAccountUsage(
  accountKey: string,
  kind: 'message' | 'flight',
  plan: PlanId = 'free'
): DailyUsageRecord {
  const key = accountKey.trim().toLowerCase() || GUEST_USAGE_KEY;
  const current = getUsageForAccount(key);
  const policy = loadQuotaPolicy();
  const rule = policy.rules[plan] || policy.rules.free;
  const nextMsgs = current.messagesUsed + (kind === 'message' ? 1 : 0);
  const nextFlights = current.flightSearchesUsed + (kind === 'flight' ? 1 : 0);
  const nowIso = new Date().toISOString();
  const hitLimitNow =
    (kind === 'message' && nextMsgs >= rule.dailyMessages) ||
    (kind === 'flight' && nextFlights >= rule.dailyFlightSearches);

  const next: DailyUsageRecord = {
    ...current,
    messagesUsed: nextMsgs,
    flightSearchesUsed: nextFlights,
    limitReachedAt: current.limitReachedAt || (hitLimitNow ? nowIso : null),
    resetAt:
      current.resetAt ||
      (hitLimitNow ? new Date(Date.now() + COOLDOWN_24H_MS).toISOString() : null),
    updatedAt: nowIso,
  };
  const map = readAllUsageMap();
  map[key] = next;
  writeAllUsageMap(map);
  return next;
}

export function resetAccountUsage(accountKey: string): DailyUsageRecord {
  const key = accountKey.trim().toLowerCase() || GUEST_USAGE_KEY;
  const fresh: DailyUsageRecord = {
    dateKey: getTodayDateKey(),
    messagesUsed: 0,
    flightSearchesUsed: 0,
    limitReachedAt: null,
    resetAt: null,
    updatedAt: new Date().toISOString(),
  };
  const map = readAllUsageMap();
  map[key] = fresh;
  writeAllUsageMap(map);
  return fresh;
}

export function simulateAccountAtLimit(accountKey: string, plan: PlanId): DailyUsageRecord {
  const key = accountKey.trim().toLowerCase() || GUEST_USAGE_KEY;
  const policy = loadQuotaPolicy();
  const rule = policy.rules[plan];
  const nowIso = new Date().toISOString();
  const maxed: DailyUsageRecord = {
    dateKey: getTodayDateKey(),
    messagesUsed: rule.dailyMessages,
    flightSearchesUsed: rule.dailyFlightSearches,
    limitReachedAt: nowIso,
    resetAt: new Date(Date.now() + COOLDOWN_24H_MS).toISOString(),
    updatedAt: nowIso,
  };
  const map = readAllUsageMap();
  map[key] = maxed;
  writeAllUsageMap(map);
  return maxed;
}

export function clearAllUsageRecords(): void {
  try {
    localStorage.removeItem(USAGE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function checkAccountQuota(params: {
  accountKey: string;
  plan: PlanId;
  isBlocked?: boolean;
  action: 'message' | 'flight';
  policy?: QuotaPolicy;
}): QuotaCheckResult {
  const policy = params.policy || loadQuotaPolicy();
  const rule = policy.rules[params.plan];
  const usage = getUsageForAccount(params.accountKey);
  const used = params.action === 'message' ? usage.messagesUsed : usage.flightSearchesUsed;
  const limit =
    params.action === 'message' ? rule.dailyMessages : rule.dailyFlightSearches;
  const remaining = Math.max(0, limit - used);
  const isNearLimit = remaining > 0 && (remaining <= 2 || used / Math.max(1, limit) >= 0.8);

  if (params.isBlocked) {
    return {
      allowed: false,
      reason: 'account_blocked',
      used,
      limit,
      remaining: 0,
      isNearLimit: false,
      plan: params.plan,
      headline: 'Acesso temporariamente suspenso',
      detail:
        'Esta conta foi bloqueada no Painel Admin. Reative a assinatura no painel ou entre com outra conta.',
    };
  }

  const reached = used >= limit;
  const effectiveResetAt =
    usage.resetAt || (reached ? new Date(Date.now() + COOLDOWN_24H_MS).toISOString() : null);
  const retryAfterSeconds = effectiveResetAt
    ? Math.max(0, Math.ceil((new Date(effectiveResetAt).getTime() - Date.now()) / 1000))
    : undefined;

  if (reached && params.plan === 'free' && policy.enforceFreeBlock) {
    return {
      allowed: false,
      reason:
        params.action === 'message' ? 'free_messages_limit' : 'free_flights_limit',
      used,
      limit,
      remaining: 0,
      isNearLimit: false,
      plan: 'free',
      resetAt: effectiveResetAt,
      retryAfterSeconds,
      headline:
        params.action === 'message'
          ? 'Você atingiu seu limite gratuito — nova liberação em 24 horas'
          : 'Limite gratuito de buscas ao vivo atingido — libera em 24 horas',
      detail:
        'Seu acesso gratuito neste dispositivo/IP renova automaticamente após 24 horas. Para continuar planejando agora sem esperar, assine o ViaIA Plus ou ViaIA Pro.',
    };
  }

  if (reached && params.plan !== 'free') {
    return {
      allowed: false,
      reason:
        params.action === 'message' ? 'plan_messages_limit' : 'plan_flights_limit',
      used,
      limit,
      remaining: 0,
      isNearLimit: false,
      plan: params.plan,
      resetAt: effectiveResetAt,
      retryAfterSeconds,
      headline: `Limite do plano ${params.plan.toUpperCase()} atingido — renova em 24 horas`,
      detail:
        params.plan === 'plus'
          ? 'Você usou toda a cota do ViaIA Plus neste ciclo de 24 horas. Faça upgrade para o ViaIA Pro & Família ou aguarde o contador zerar.'
          : 'Você atingiu a cota máxima de segurança do ViaIA Pro neste ciclo de 24 horas. O acesso renova automaticamente quando o tempo terminar.',
    };
  }

  return {
    allowed: true,
    used,
    limit,
    remaining,
    isNearLimit,
    plan: params.plan,
  };
}
