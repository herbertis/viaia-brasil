import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import type { PlanId } from '../../src/services/accountService.ts';
import type {
  QuotaBlockReason,
  QuotaCheckResult,
  QuotaPolicy,
} from '../../src/services/quotaService.ts';

export interface IpDeviceRecord {
  ip: string;
  dateKey: string;
  messagesUsed: number;
  flightSearchesUsed: number;
  limitReachedAt: string | null;
  resetAt: string | null;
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

export interface ClientRequestInfo {
  ip: string;
  deviceLabel: string;
  locationLabel: string;
}

export interface QuotaUserContext {
  plan?: PlanId;
  email?: string | null;
  name?: string | null;
  isAccountBlocked?: boolean;
}

export interface IpQuotaSnapshot {
  ip: string;
  record: IpDeviceRecord;
  policy: QuotaPolicy;
  messageQuota: QuotaCheckResult;
  flightQuota: QuotaCheckResult;
}

export type AdminIpAction =
  | 'reset'
  | 'block'
  | 'unblock'
  | 'simulate_limit'
  | 'toggle_vip'
  | 'remove'
  | 'reset_all';

interface CloudflareKvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

const KV_POLICY_KEY = 'viaia:global_policy_v1';
const KV_REGISTRY_KEY = 'viaia:ip_registry_v1';
const MAX_TRACKED_IPS = 300;

export const SERVER_ADMIN_ACCESS_TOKEN = 'viaia-grupo03-admin-1e1efea5';

export const SERVER_DEFAULT_QUOTA_POLICY: QuotaPolicy = {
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

const IS_CLOUDFLARE_WORKER =
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

const LOCAL_DATA_DIR = IS_CLOUDFLARE_WORKER
  ? '/tmp/viaia-data'
  : process.env.CLOUDFLARE_WORKER || process.env.VERCEL
    ? path.join(os.tmpdir(), 'viaia-data')
    : path.resolve(process.cwd(), 'server', 'data');

const LOCAL_STORE_PATH = path.join(LOCAL_DATA_DIR, 'viaia-ip-quotas.json');

interface LocalStoreShape {
  policy: QuotaPolicy;
  registry: Record<string, IpDeviceRecord>;
}

let memoryStore: LocalStoreShape = {
  policy: SERVER_DEFAULT_QUOTA_POLICY,
  registry: {},
};

function getKvBinding(): CloudflareKvLike | null {
  const g = globalThis as unknown as { __VIAIA_KV__?: CloudflareKvLike };
  return g.__VIAIA_KV__ || null;
}

function getBrazilDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function parseDeviceLabel(uaRaw: string): string {
  const ua = uaRaw || '';
  let osLabel = 'Desktop';
  if (/iPhone/i.test(ua)) osLabel = 'iPhone';
  else if (/iPad/i.test(ua)) osLabel = 'iPad';
  else if (/Android/i.test(ua)) osLabel = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) osLabel = 'macOS';
  else if (/Windows/i.test(ua)) osLabel = 'Windows';
  else if (/Linux/i.test(ua)) osLabel = 'Linux';

  let browser = 'Navegador';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua)) browser = 'Opera';
  else if (/CriOS|Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/FxiOS|Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/curl\//i.test(ua)) browser = 'CLI';

  return `${osLabel} · ${browser}`;
}

export function extractClientRequestInfo(req: IncomingMessage): ClientRequestInfo {
  const h = req.headers;
  const headerStr = (key: string): string => {
    const val = h[key];
    if (Array.isArray(val)) return val[0] || '';
    return typeof val === 'string' ? val : '';
  };

  const ipRaw =
    headerStr('x-viaia-client-ip') ||
    headerStr('cf-connecting-ip') ||
    headerStr('x-forwarded-for').split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    '127.0.0.1';

  const ip = ipRaw.replace(/^::ffff:/, '').trim() || '127.0.0.1';
  const ua = headerStr('user-agent');
  const city = headerStr('x-viaia-client-city');
  const region = headerStr('x-viaia-client-region');
  const country = headerStr('x-viaia-client-country');

  let locationLabel = 'Brasil';
  if (city && region) locationLabel = `${city}, ${region}`;
  else if (city && country) locationLabel = `${city}, ${country}`;
  else if (region) locationLabel = `${region}, ${country || 'BR'}`;
  else if (country) locationLabel = country === 'BR' ? 'Brasil' : country;
  else if (ip === '127.0.0.1' || ip === '::1') locationLabel = 'Localhost (Dev)';

  return {
    ip,
    deviceLabel: parseDeviceLabel(ua),
    locationLabel,
  };
}

export function verifyCorporateAdminRequest(req: IncomingMessage): boolean {
  const token = String(req.headers['x-viaia-admin-key'] || '').trim();
  if (!token) return false;
  if (token === SERVER_ADMIN_ACCESS_TOKEN) return true;
  const envPin = (process.env.VIAIA_ADMIN_PIN || '').trim();
  if (envPin && token === envPin) return true;
  return false;
}

function sanitizePolicy(raw: Partial<QuotaPolicy> | null | undefined): QuotaPolicy {
  const free = raw?.rules?.free;
  const plus = raw?.rules?.plus;
  const pro = raw?.rules?.pro;
  return {
    enforceFreeBlock:
      typeof raw?.enforceFreeBlock === 'boolean'
        ? raw.enforceFreeBlock
        : SERVER_DEFAULT_QUOTA_POLICY.enforceFreeBlock,
    rules: {
      free: {
        ...SERVER_DEFAULT_QUOTA_POLICY.rules.free,
        ...(free || {}),
        dailyMessages: Math.max(
          1,
          Math.min(500, Math.round(free?.dailyMessages ?? SERVER_DEFAULT_QUOTA_POLICY.rules.free.dailyMessages))
        ),
        dailyFlightSearches: Math.max(
          1,
          Math.min(
            200,
            Math.round(free?.dailyFlightSearches ?? SERVER_DEFAULT_QUOTA_POLICY.rules.free.dailyFlightSearches)
          )
        ),
        maxPassengers: Math.max(
          1,
          Math.min(9, Math.round(free?.maxPassengers ?? SERVER_DEFAULT_QUOTA_POLICY.rules.free.maxPassengers))
        ),
      },
      plus: {
        ...SERVER_DEFAULT_QUOTA_POLICY.rules.plus,
        ...(plus || {}),
        dailyMessages: Math.max(
          5,
          Math.min(1000, Math.round(plus?.dailyMessages ?? SERVER_DEFAULT_QUOTA_POLICY.rules.plus.dailyMessages))
        ),
        dailyFlightSearches: Math.max(
          2,
          Math.min(
            500,
            Math.round(plus?.dailyFlightSearches ?? SERVER_DEFAULT_QUOTA_POLICY.rules.plus.dailyFlightSearches)
          )
        ),
        maxPassengers: Math.max(
          1,
          Math.min(9, Math.round(plus?.maxPassengers ?? SERVER_DEFAULT_QUOTA_POLICY.rules.plus.maxPassengers))
        ),
      },
      pro: {
        ...SERVER_DEFAULT_QUOTA_POLICY.rules.pro,
        ...(pro || {}),
        dailyMessages: Math.max(
          10,
          Math.min(5000, Math.round(pro?.dailyMessages ?? SERVER_DEFAULT_QUOTA_POLICY.rules.pro.dailyMessages))
        ),
        dailyFlightSearches: Math.max(
          5,
          Math.min(
            1000,
            Math.round(pro?.dailyFlightSearches ?? SERVER_DEFAULT_QUOTA_POLICY.rules.pro.dailyFlightSearches)
          )
        ),
        maxPassengers: Math.max(
          1,
          Math.min(12, Math.round(pro?.maxPassengers ?? SERVER_DEFAULT_QUOTA_POLICY.rules.pro.maxPassengers))
        ),
      },
    },
  };
}

function readLocalStore(): LocalStoreShape {
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf-8')) as Partial<LocalStoreShape>;
      memoryStore = {
        policy: sanitizePolicy(parsed.policy),
        registry: parsed.registry && typeof parsed.registry === 'object' ? parsed.registry : {},
      };
    }
  } catch {
    // fallback em memória
  }
  return memoryStore;
}

function writeLocalStore(next: LocalStoreShape): void {
  memoryStore = next;
  try {
    if (!fs.existsSync(LOCAL_DATA_DIR)) {
      fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // fallback em memória em ambientes read-only
  }
}

export async function loadGlobalQuotaPolicy(): Promise<QuotaPolicy> {
  const kv = getKvBinding();
  if (kv) {
    try {
      const raw = await kv.get(KV_POLICY_KEY);
      if (raw) return sanitizePolicy(JSON.parse(raw) as Partial<QuotaPolicy>);
    } catch {
      // fallback default
    }
    return SERVER_DEFAULT_QUOTA_POLICY;
  }
  return readLocalStore().policy;
}

export async function saveGlobalQuotaPolicy(policy: Partial<QuotaPolicy>): Promise<QuotaPolicy> {
  const sanitized = sanitizePolicy(policy);
  const kv = getKvBinding();
  if (kv) {
    await kv.put(KV_POLICY_KEY, JSON.stringify(sanitized));
    return sanitized;
  }
  const local = readLocalStore();
  writeLocalStore({ ...local, policy: sanitized });
  return sanitized;
}

async function loadIpRegistry(): Promise<Record<string, IpDeviceRecord>> {
  const kv = getKvBinding();
  if (kv) {
    try {
      const raw = await kv.get(KV_REGISTRY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, IpDeviceRecord>;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // fallback empty
    }
    return {};
  }
  return { ...readLocalStore().registry };
}

async function saveIpRegistry(registry: Record<string, IpDeviceRecord>): Promise<void> {
  // Mantém os 300 IPs mais recentes para manter leitura/escrita ultrarrápida no KV
  const entries = Object.values(registry);
  let trimmed = registry;
  if (entries.length > MAX_TRACKED_IPS) {
    entries.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
    trimmed = {};
    for (const item of entries.slice(0, MAX_TRACKED_IPS)) {
      trimmed[item.ip] = item;
    }
  }

  const kv = getKvBinding();
  if (kv) {
    await kv.put(KV_REGISTRY_KEY, JSON.stringify(trimmed));
    return;
  }
  const local = readLocalStore();
  writeLocalStore({ ...local, registry: trimmed });
}

const COOLDOWN_24H_MS = 24 * 60 * 60 * 1000;

function normalizeRecordForToday(record: IpDeviceRecord, todayKey: string): IpDeviceRecord {
  // Regra estrita de 24 horas corridas a partir do momento em que o IP atingiu o limite!
  if (record.resetAt) {
    const resetMs = new Date(record.resetAt).getTime();
    if (Number.isFinite(resetMs)) {
      if (Date.now() < resetMs) {
        // Ainda dentro da janela de 24h: mantém consumo e trava ativos mesmo se virar meia-noite
        return record;
      }
      // 24 horas completas se passaram: libera automaticamente!
      return {
        ...record,
        dateKey: todayKey,
        messagesUsed: 0,
        flightSearchesUsed: 0,
        limitReachedAt: null,
        resetAt: null,
      };
    }
  }

  if (record.dateKey === todayKey) {
    return {
      ...record,
      limitReachedAt: record.limitReachedAt ?? null,
      resetAt: record.resetAt ?? null,
    };
  }
  return {
    ...record,
    dateKey: todayKey,
    messagesUsed: 0,
    flightSearchesUsed: 0,
    limitReachedAt: null,
    resetAt: null,
  };
}

function evaluateIpQuota(params: {
  record: IpDeviceRecord;
  policy: QuotaPolicy;
  action: 'message' | 'flight';
  isAccountBlocked?: boolean;
}): QuotaCheckResult {
  const { record, policy, action, isAccountBlocked } = params;
  const plan = record.plan || 'free';
  const rule = policy.rules[plan] || policy.rules.free;
  const used = action === 'message' ? record.messagesUsed : record.flightSearchesUsed;
  const limit = action === 'message' ? rule.dailyMessages : rule.dailyFlightSearches;

  if (record.isBlocked || isAccountBlocked) {
    return {
      allowed: false,
      reason: 'account_blocked',
      used,
      limit,
      remaining: 0,
      isNearLimit: true,
      plan,
      resetAt: null,
      headline: 'Acesso temporariamente bloqueado neste dispositivo',
      detail:
        'Este endereço IP ou conta está com acesso restrito pela administração da ViaIA. Entre em contato com o suporte ou tente novamente mais tarde.',
    };
  }

  if (record.isUnlimitedOverride) {
    return {
      allowed: true,
      used,
      limit: 999,
      remaining: 999,
      isNearLimit: false,
      plan,
      resetAt: null,
    };
  }

  const remaining = Math.max(0, limit - used);
  const isNearLimit = remaining <= 1;

  if (used >= limit) {
    if (plan === 'free' && !policy.enforceFreeBlock) {
      return { allowed: true, used, limit, remaining: 0, isNearLimit: true, plan, resetAt: null };
    }
    const reason: QuotaBlockReason =
      plan === 'free'
        ? action === 'message'
          ? 'free_messages_limit'
          : 'free_flights_limit'
        : action === 'message'
          ? 'plan_messages_limit'
          : 'plan_flights_limit';

    const effectiveResetAt =
      record.resetAt || new Date(Date.now() + COOLDOWN_24H_MS).toISOString();
    const retryAfterSeconds = Math.max(
      0,
      Math.ceil((new Date(effectiveResetAt).getTime() - Date.now()) / 1000)
    );

    const headline =
      plan === 'free'
        ? action === 'message'
          ? 'Você atingiu seu limite gratuito — nova liberação em 24 horas'
          : 'Limite gratuito de buscas ao vivo atingido — libera em 24 horas'
        : action === 'message'
          ? `Limite do plano ${plan.toUpperCase()} atingido — renova em 24 horas`
          : `Limite de buscas do plano ${plan.toUpperCase()} atingido — renova em 24 horas`;

    const detail =
      plan === 'free'
        ? `O plano Grátis libera ${policy.rules.free.dailyMessages} mensagens e ${policy.rules.free.dailyFlightSearches} buscas ao vivo a cada 24 horas neste dispositivo/IP. Assine o ViaIA Plus (R$ 19,90/mês) ou ViaIA Pro (R$ 39,90/mês) para desbloquear imediatamente, ou aguarde o contador zerar.`
        : 'Você atingiu o limite do seu plano neste ciclo de 24 horas. Faça upgrade para continuar agora ou aguarde o contador zerar automaticamente.';

    return {
      allowed: false,
      reason,
      used,
      limit,
      remaining: 0,
      isNearLimit: true,
      plan,
      resetAt: effectiveResetAt,
      retryAfterSeconds,
      headline,
      detail,
    };
  }

  return {
    allowed: true,
    used,
    limit,
    remaining,
    isNearLimit,
    plan,
    resetAt: record.resetAt ?? null,
  };
}

function buildUpsertedRecord(
  existing: IpDeviceRecord | undefined,
  client: ClientRequestInfo,
  userCtx: QuotaUserContext,
  todayKey: string,
  incrementVisit: boolean
): IpDeviceRecord {
  const nowIso = new Date().toISOString();
  const base = existing ? normalizeRecordForToday(existing, todayKey) : null;
  const plan: PlanId =
    userCtx.plan === 'plus' || userCtx.plan === 'pro' || userCtx.plan === 'free'
      ? userCtx.plan
      : base?.plan || 'free';

  return {
    ip: client.ip,
    dateKey: todayKey,
    messagesUsed: base?.messagesUsed ?? 0,
    flightSearchesUsed: base?.flightSearchesUsed ?? 0,
    limitReachedAt: base?.limitReachedAt ?? null,
    resetAt: base?.resetAt ?? null,
    totalVisits: (base?.totalVisits ?? 0) + (incrementVisit ? 1 : 0),
    plan: userCtx.email ? plan : 'free',
    userEmail: userCtx.email ? userCtx.email.toLowerCase() : null,
    userName: userCtx.name || null,
    deviceLabel: client.deviceLabel || base?.deviceLabel || 'Navegador',
    locationLabel:
      client.locationLabel !== 'Brasil'
        ? client.locationLabel
        : base?.locationLabel || client.locationLabel,
    isBlocked: base?.isBlocked ?? false,
    isUnlimitedOverride: base?.isUnlimitedOverride ?? false,
    firstSeenAt: base?.firstSeenAt || nowIso,
    lastSeenAt: nowIso,
  };
}

export async function getIpQuotaSnapshot(
  client: ClientRequestInfo,
  userCtx: QuotaUserContext = {},
  recordVisit = true
): Promise<IpQuotaSnapshot> {
  const todayKey = getBrazilDateKey();
  const [policy, registry] = await Promise.all([loadGlobalQuotaPolicy(), loadIpRegistry()]);
  const prev = registry[client.ip];
  const next = buildUpsertedRecord(prev, client, userCtx, todayKey, recordVisit);

  // Grava apenas quando é um novo IP, mudou dia/perfil/dispositivo ou visita registrada
  const shouldPersist =
    !prev ||
    prev.dateKey !== next.dateKey ||
    prev.userEmail !== next.userEmail ||
    prev.plan !== next.plan ||
    prev.deviceLabel !== next.deviceLabel ||
    recordVisit;

  if (shouldPersist) {
    registry[client.ip] = next;
    await saveIpRegistry(registry);
  }

  return {
    ip: client.ip,
    record: next,
    policy,
    messageQuota: evaluateIpQuota({
      record: next,
      policy,
      action: 'message',
      isAccountBlocked: userCtx.isAccountBlocked,
    }),
    flightQuota: evaluateIpQuota({
      record: next,
      policy,
      action: 'flight',
      isAccountBlocked: userCtx.isAccountBlocked,
    }),
  };
}

export async function consumeIpQuota(
  client: ClientRequestInfo,
  action: 'message' | 'flight',
  userCtx: QuotaUserContext = {}
): Promise<{
  allowed: boolean;
  check: QuotaCheckResult;
  snapshot: IpQuotaSnapshot;
}> {
  const todayKey = getBrazilDateKey();
  const [policy, registry] = await Promise.all([loadGlobalQuotaPolicy(), loadIpRegistry()]);
  const current = buildUpsertedRecord(registry[client.ip], client, userCtx, todayKey, false);

  const checkBefore = evaluateIpQuota({
    record: current,
    policy,
    action,
    isAccountBlocked: userCtx.isAccountBlocked,
  });

  if (!checkBefore.allowed) {
    registry[client.ip] = current;
    await saveIpRegistry(registry);
    return {
      allowed: false,
      check: checkBefore,
      snapshot: {
        ip: client.ip,
        record: current,
        policy,
        messageQuota: evaluateIpQuota({
          record: current,
          policy,
          action: 'message',
          isAccountBlocked: userCtx.isAccountBlocked,
        }),
        flightQuota: evaluateIpQuota({
          record: current,
          policy,
          action: 'flight',
          isAccountBlocked: userCtx.isAccountBlocked,
        }),
      },
    };
  }

  const nextMsgs = action === 'message' ? current.messagesUsed + 1 : current.messagesUsed;
  const nextFlights =
    action === 'flight' ? current.flightSearchesUsed + 1 : current.flightSearchesUsed;
  const rule = policy.rules[current.plan] || policy.rules.free;
  const shouldEnforceLock =
    !current.isUnlimitedOverride && (current.plan !== 'free' || policy.enforceFreeBlock);
  const reachedNow =
    shouldEnforceLock &&
    ((action === 'message' && nextMsgs >= rule.dailyMessages) ||
      (action === 'flight' && nextFlights >= rule.dailyFlightSearches));
  const nowIso = new Date().toISOString();

  const updated: IpDeviceRecord = {
    ...current,
    messagesUsed: nextMsgs,
    flightSearchesUsed: nextFlights,
    limitReachedAt: current.limitReachedAt || (reachedNow ? nowIso : null),
    resetAt:
      current.resetAt ||
      (reachedNow ? new Date(Date.now() + COOLDOWN_24H_MS).toISOString() : null),
    lastSeenAt: nowIso,
  };

  registry[client.ip] = updated;
  await saveIpRegistry(registry);

  const messageQuota = evaluateIpQuota({
    record: updated,
    policy,
    action: 'message',
    isAccountBlocked: userCtx.isAccountBlocked,
  });
  const flightQuota = evaluateIpQuota({
    record: updated,
    policy,
    action: 'flight',
    isAccountBlocked: userCtx.isAccountBlocked,
  });

  return {
    allowed: true,
    check: action === 'message' ? messageQuota : flightQuota,
    snapshot: {
      ip: client.ip,
      record: updated,
      policy,
      messageQuota,
      flightQuota,
    },
  };
}

export async function listAllIpDevicesForAdmin(currentAdminIp: string): Promise<{
  currentIp: string;
  dateKey: string;
  storageMode: 'cloudflare_kv' | 'local_store';
  policy: QuotaPolicy;
  devices: IpDeviceRecord[];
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
}> {
  const todayKey = getBrazilDateKey();
  const [policy, registry] = await Promise.all([loadGlobalQuotaPolicy(), loadIpRegistry()]);

  const devices = Object.values(registry)
    .map((rec) => normalizeRecordForToday(rec, todayKey))
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));

  let guestFreeDevices = 0;
  let loggedDevices = 0;
  let blockedCount = 0;
  let atLimitCount = 0;
  let vipCount = 0;
  let totalMessagesToday = 0;
  let totalFlightsToday = 0;

  for (const d of devices) {
    totalMessagesToday += d.messagesUsed;
    totalFlightsToday += d.flightSearchesUsed;
    if (d.userEmail) loggedDevices += 1;
    else guestFreeDevices += 1;
    if (d.isBlocked) blockedCount += 1;
    if (d.isUnlimitedOverride) vipCount += 1;
    const rule = policy.rules[d.plan] || policy.rules.free;
    if (
      !d.isBlocked &&
      !d.isUnlimitedOverride &&
      (d.messagesUsed >= rule.dailyMessages || d.flightSearchesUsed >= rule.dailyFlightSearches)
    ) {
      atLimitCount += 1;
    }
  }

  return {
    currentIp: currentAdminIp,
    dateKey: todayKey,
    storageMode: getKvBinding() ? 'cloudflare_kv' : 'local_store',
    policy,
    devices,
    stats: {
      totalDevices: devices.length,
      guestFreeDevices,
      loggedDevices,
      blockedCount,
      atLimitCount,
      vipCount,
      totalMessagesToday,
      totalFlightsToday,
    },
  };
}

export async function runAdminIpAction(
  targetIp: string,
  action: AdminIpAction
): Promise<{ ok: boolean; message: string }> {
  const todayKey = getBrazilDateKey();
  const [policy, registry] = await Promise.all([loadGlobalQuotaPolicy(), loadIpRegistry()]);

  if (action === 'reset_all') {
    for (const ip of Object.keys(registry)) {
      registry[ip] = {
        ...registry[ip],
        dateKey: todayKey,
        messagesUsed: 0,
        flightSearchesUsed: 0,
        limitReachedAt: null,
        resetAt: null,
      };
    }
    await saveIpRegistry(registry);
    return {
      ok: true,
      message: `Cotas e travas de 24h zeradas remotamente para todos os ${Object.keys(registry).length} dispositivos/IPs.`,
    };
  }

  const cleanIp = targetIp.trim();
  const existing = registry[cleanIp];
  if (!existing) {
    return { ok: false, message: `IP ${cleanIp} não encontrado no registro.` };
  }

  const rec = normalizeRecordForToday(existing, todayKey);

  if (action === 'remove') {
    delete registry[cleanIp];
    await saveIpRegistry(registry);
    return { ok: true, message: `Registro do IP ${cleanIp} removido.` };
  }

  if (action === 'reset') {
    registry[cleanIp] = {
      ...rec,
      dateKey: todayKey,
      messagesUsed: 0,
      flightSearchesUsed: 0,
      limitReachedAt: null,
      resetAt: null,
      isBlocked: false,
    };
    await saveIpRegistry(registry);
    return {
      ok: true,
      message: `Cota e trava de 24h do IP ${cleanIp} zeradas remotamente (0 msgs · 0 voos). O dispositivo já pode usar novamente.`,
    };
  }

  if (action === 'block') {
    registry[cleanIp] = { ...rec, isBlocked: true };
    await saveIpRegistry(registry);
    return { ok: true, message: `IP ${cleanIp} bloqueado globalmente.` };
  }

  if (action === 'unblock') {
    registry[cleanIp] = { ...rec, isBlocked: false };
    await saveIpRegistry(registry);
    return { ok: true, message: `IP ${cleanIp} desbloqueado.` };
  }

  if (action === 'simulate_limit') {
    const rule = policy.rules[rec.plan] || policy.rules.free;
    const nowIso = new Date().toISOString();
    registry[cleanIp] = {
      ...rec,
      dateKey: todayKey,
      isUnlimitedOverride: false,
      messagesUsed: rule.dailyMessages,
      flightSearchesUsed: rule.dailyFlightSearches,
      limitReachedAt: nowIso,
      resetAt: new Date(Date.now() + COOLDOWN_24H_MS).toISOString(),
    };
    await saveIpRegistry(registry);
    return {
      ok: true,
      message: `Limite atingido + trava de 24h aplicada remotamente ao IP ${cleanIp}.`,
    };
  }

  if (action === 'toggle_vip') {
    const nextVip = !rec.isUnlimitedOverride;
    registry[cleanIp] = {
      ...rec,
      isUnlimitedOverride: nextVip,
      isBlocked: nextVip ? false : rec.isBlocked,
    };
    await saveIpRegistry(registry);
    return {
      ok: true,
      message: nextVip
        ? `IP ${cleanIp} liberado como VIP sem limite diário.`
        : `IP ${cleanIp} voltou às regras normais do plano ${rec.plan.toUpperCase()}.`,
    };
  }

  return { ok: false, message: 'Ação desconhecida.' };
}
