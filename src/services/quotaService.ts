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
  headline?: string;
  detail?: string;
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
  if (!existing || existing.dateKey !== today) {
    return {
      dateKey: today,
      messagesUsed: 0,
      flightSearchesUsed: 0,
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
    if (v && v.dateKey === today) {
      filtered[k] = v;
    }
  }
  return filtered;
}

export function incrementAccountUsage(
  accountKey: string,
  kind: 'message' | 'flight'
): DailyUsageRecord {
  const key = accountKey.trim().toLowerCase() || GUEST_USAGE_KEY;
  const current = getUsageForAccount(key);
  const next: DailyUsageRecord = {
    ...current,
    messagesUsed: current.messagesUsed + (kind === 'message' ? 1 : 0),
    flightSearchesUsed: current.flightSearchesUsed + (kind === 'flight' ? 1 : 0),
    updatedAt: new Date().toISOString(),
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
  const maxed: DailyUsageRecord = {
    dateKey: getTodayDateKey(),
    messagesUsed: rule.dailyMessages,
    flightSearchesUsed: rule.dailyFlightSearches,
    updatedAt: new Date().toISOString(),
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
      headline:
        params.action === 'message'
          ? `Limite diário do plano Grátis atingido (${used}/${limit} mensagens)`
          : `Limite diário de buscas ao vivo do plano Grátis atingido (${used}/${limit})`,
      detail:
        'Para proteger nossas IAs e APIs gratuitas de voos, o plano Grátis renova a cota diariamente. Faça upgrade para o ViaIA Plus ou Pro e continue planejando agora.',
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
      headline: `Cota diária do plano atingida (${used}/${limit})`,
      detail:
        params.plan === 'plus'
          ? 'Você atingiu o limite diário do ViaIA Plus. Faça upgrade para o ViaIA Pro & Família ou aguarde a renovação amanhã.'
          : 'Você atingiu a cota máxima diária de segurança do ViaIA Pro hoje. A cota renova automaticamente amanhã.',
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
