import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ALL_AIRPORT_LIST,
  BRAZILIAN_AIRLINES,
} from '../src/data/brazilAviation.ts';
import type { TravelCriteria } from '../src/types/viaia.ts';
import { runAIChatTurn, testAllIntegrations } from './services/aiOrchestrator.ts';
import {
  getPublicIntegrationsStatus,
  isCloudDeployment,
  saveIntegrationSecrets,
  verifyAdminPin,
  type ViaIAIntegrationSecrets,
} from './services/configStore.ts';
import {
  clearFlightCache,
  getFlightCacheSize,
  searchBrazilianFlights,
} from './services/flightAggregator.ts';
import { buildDestinationCompleteBundle } from './services/destinationBundleService.ts';
import {
  consumeIpQuota,
  extractClientRequestInfo,
  getIpQuotaSnapshot,
  listAllIpDevicesForAdmin,
  runAdminIpAction,
  saveGlobalQuotaPolicy,
  verifyCorporateAdminRequest,
  type AdminIpAction,
} from './services/ipQuotaStore.ts';
import type { PlanId } from '../src/services/accountService.ts';
import type { QuotaPolicy } from '../src/services/quotaService.ts';

interface StoredAlertRow {
  id: string;
  userId: string;
  status: string;
  payloadJson: string;
  updatedAt: string;
}

interface StoreShape {
  alerts: Record<string, StoredAlertRow>;
  events: unknown[];
}

const IS_CLOUDFLARE_WORKER =
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

const IS_SERVERLESS = Boolean(
  IS_CLOUDFLARE_WORKER ||
    process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.CLOUDFLARE_WORKER
);

const DATA_DIR = IS_CLOUDFLARE_WORKER
  ? '/tmp/viaia-data'
  : IS_SERVERLESS
    ? path.join(os.tmpdir(), 'viaia-data')
    : path.resolve(process.cwd(), 'server', 'data');

const JSON_DB_PATH = path.join(DATA_DIR, 'viaia-poc-store.json');

let memoryStore: StoreShape = { alerts: {}, events: [] };

function ensureStore(): StoreShape {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(JSON_DB_PATH)) {
      fs.writeFileSync(JSON_DB_PATH, JSON.stringify(memoryStore, null, 2), 'utf-8');
      return memoryStore;
    }
    memoryStore = JSON.parse(fs.readFileSync(JSON_DB_PATH, 'utf-8')) as StoreShape;
    return memoryStore;
  } catch {
    return memoryStore;
  }
}

function saveStore(store: StoreShape): void {
  memoryStore = store;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // Fallback em memória em ambientes read-only
  }
}

type MaybeParsedRequest = IncomingMessage & { body?: unknown };

function readJsonBody(req: MaybeParsedRequest): Promise<Record<string, unknown>> {
  // Suporte nativo à Vercel Serverless (onde req.body já pode vir pré-parseado)
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return Promise.resolve(req.body ? (JSON.parse(req.body) as Record<string, unknown>) : {});
      } catch (err) {
        return Promise.reject(err);
      }
    }
    if (typeof req.body === 'object') {
      return Promise.resolve(req.body as Record<string, unknown>);
    }
  }

  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
      if (body.length > 2_000_000) {
        reject(new Error('Payload excede o limite permitido.'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? (JSON.parse(body) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export async function handleViaIAApiRequest(
  req: MaybeParsedRequest,
  res: ServerResponse
): Promise<boolean> {
  if (!req.url?.startsWith('/api/')) {
    return false;
  }

  const url = new URL(req.url, 'http://localhost');

  try {
    // 1. Health check & status real da plataforma
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const store = ensureStore();
      const integrations = await getPublicIntegrationsStatus(getFlightCacheSize());
      sendJson(res, 200, {
        ok: true,
        service: 'ViaIA Brasil · Multi-AI & Real Flight Aggregator',
        environment: isCloudDeployment() ? 'cloud' : 'local',
        mode: integrations.flights.mode,
        aiPrimaryProvider: integrations.ai.primaryProvider,
        aiChain: integrations.ai.activeChain,
        activeAirlinesBrazil: Object.values(BRAZILIAN_AIRLINES)
          .filter((a) => a.status === 'active')
          .map((a) => `${a.shortName} (${a.iata})`),
        persistedAlerts: Object.keys(store.alerts).length,
        persistedEvents: store.events.length,
        cacheEntries: integrations.cacheEntries,
        timestamp: new Date().toISOString(),
      });
      return true;
    }

    // 2. Catálogo real de companhias aéreas e aeroportos do Brasil
    if (req.method === 'GET' && url.pathname === '/api/airlines') {
      sendJson(res, 200, {
        airlines: Object.values(BRAZILIAN_AIRLINES),
        airports: ALL_AIRPORT_LIST,
      });
      return true;
    }

    // 3. Status mascarado de todas as integrações gratuitas
    if (req.method === 'GET' && url.pathname === '/api/integrations') {
      const status = await getPublicIntegrationsStatus(getFlightCacheSize());
      sendJson(res, 200, status);
      return true;
    }

    // 4. Salvar chaves gratuitas com segurança no backend
    if (req.method === 'POST' && url.pathname === '/api/integrations') {
      const pinHeader = req.headers?.['x-admin-pin'];
      const providedPin = Array.isArray(pinHeader) ? pinHeader[0] : pinHeader;
      if (!verifyAdminPin(providedPin)) {
        sendJson(res, 403, {
          ok: false,
          error: 'Alteração protegida por VIAIA_ADMIN_PIN no servidor de apresentação.',
        });
        return true;
      }

      const body = (await readJsonBody(req)) as Partial<ViaIAIntegrationSecrets>;
      saveIntegrationSecrets(body);
      clearFlightCache();
      const status = await getPublicIntegrationsStatus(getFlightCacheSize());
      sendJson(res, 200, { ok: true, status });
      return true;
    }

    // 5. Testar conectividade real com IAs e APIs de voos
    if (req.method === 'POST' && url.pathname === '/api/integrations/test') {
      const results = await testAllIntegrations();
      const status = await getPublicIntegrationsStatus(getFlightCacheSize());
      sendJson(res, 200, { ok: true, results, status });
      return true;
    }

    // 6. Chat conversacional com Orquestrador Multi-IA
    if (req.method === 'POST' && url.pathname === '/api/ai/chat') {
      const body = await readJsonBody(req);
      const message = String(body.message || '').trim();
      if (!message) {
        sendJson(res, 400, { error: 'Mensagem vazia.' });
        return true;
      }
      const currentCriteria = body.currentCriteria as TravelCriteria;
      const history = Array.isArray(body.history)
        ? (body.history as Array<{ role: 'user' | 'assistant'; content: string }>)
        : [];

      const bridgeHeader = req.headers?.['x-viaia-bridge'];
      const skipCloudBridge = (Array.isArray(bridgeHeader) ? bridgeHeader[0] : bridgeHeader) === '1';

      const result = await runAIChatTurn({ message, currentCriteria, history, skipCloudBridge });
      sendJson(res, 200, result);
      return true;
    }

    // 7. Busca real de preços de voos (todas as companhias brasileiras)
    if (req.method === 'POST' && url.pathname === '/api/flights/search') {
      const body = await readJsonBody(req);
      const criteria = body.criteria as TravelCriteria;
      const excludedOpportunityIds = Array.isArray(body.excludedOpportunityIds)
        ? (body.excludedOpportunityIds as string[])
        : [];
      const forceRefresh = Boolean(body.forceRefresh);
      const maxResults = typeof body.maxResults === 'number' ? body.maxResults : 6;
      const skipAiEnrichment = Boolean(body.skipAiEnrichment);

      const result = await searchBrazilianFlights(criteria, {
        excludedOpportunityIds,
        forceRefresh,
        maxResults,
        skipAiEnrichment,
      });
      sendJson(res, 200, result);
      return true;
    }

    // 7b. Pacote Completo do Destino (Clima ao vivo Open-Meteo + Hotéis + Roteiro + Restaurantes + Segurança)
    if (req.method === 'POST' && url.pathname === '/api/destination/bundle') {
      const body = await readJsonBody(req);
      const destinationCode = String(body.destinationCode || 'MCZ').toUpperCase();
      const checkInIso = String(body.checkInIso || new Date(Date.now() + 28 * 86400000).toISOString().slice(0, 10));
      const nights = typeof body.nights === 'number' ? body.nights : 5;
      const checkOutIso = String(
        body.checkOutIso ||
          new Date(new Date(`${checkInIso}T12:00:00`).getTime() + nights * 86400000)
            .toISOString()
            .slice(0, 10)
      );
      const passengers = typeof body.passengers === 'number' ? body.passengers : 2;
      const bestFlightPerPerson =
        typeof body.bestFlightPerPerson === 'number' ? body.bestFlightPerPerson : undefined;

      const bundle = await buildDestinationCompleteBundle({
        destinationCode,
        checkInIso,
        checkOutIso,
        nights,
        passengers,
        bestFlightPerPerson,
      });
      sendJson(res, 200, bundle);
      return true;
    }

    // 8. Alertas persistidos
    if (req.method === 'GET' && url.pathname === '/api/alerts') {
      const store = ensureStore();
      const userId = url.searchParams.get('userId');
      const all = Object.values(store.alerts).map((row) => JSON.parse(row.payloadJson));
      const filtered = userId
        ? all.filter((a: { userId?: string }) => a.userId === userId)
        : all;
      sendJson(res, 200, { alerts: filtered });
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/alerts') {
      const body = await readJsonBody(req);
      const id = String(body.id || `alert-${Date.now()}`);
      const userId = String(body.userId || 'anonymous');
      const status = String(body.status || 'active');

      const store = ensureStore();
      store.alerts[id] = {
        id,
        userId,
        status,
        payloadJson: JSON.stringify(body),
        updatedAt: new Date().toISOString(),
      };
      saveStore(store);

      sendJson(res, 200, { ok: true, alert: body });
      return true;
    }

    // 9. Telemetria
    if (req.method === 'POST' && url.pathname === '/api/events') {
      const body = await readJsonBody(req);
      const store = ensureStore();
      store.events.unshift(body);
      if (store.events.length > 500) {
        store.events = store.events.slice(0, 500);
      }
      saveStore(store);
      sendJson(res, 200, { ok: true });
      return true;
    }

    // 10. Cota Global por IP (Visitantes Grátis & Usuários — Cloudflare KV)
    if (req.method === 'POST' && url.pathname === '/api/quota/status') {
      const body = await readJsonBody(req);
      const client = extractClientRequestInfo(req);
      const snapshot = await getIpQuotaSnapshot(
        client,
        {
          plan: (body.plan as PlanId | undefined) || 'free',
          email: typeof body.email === 'string' ? body.email : null,
          name: typeof body.name === 'string' ? body.name : null,
          isAccountBlocked: Boolean(body.isAccountBlocked),
        },
        body.recordVisit !== false
      );
      sendJson(res, 200, snapshot);
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/quota/consume') {
      const body = await readJsonBody(req);
      const client = extractClientRequestInfo(req);
      const action = body.action === 'flight' ? 'flight' : 'message';
      const result = await consumeIpQuota(client, action, {
        plan: (body.plan as PlanId | undefined) || 'free',
        email: typeof body.email === 'string' ? body.email : null,
        name: typeof body.name === 'string' ? body.name : null,
        isAccountBlocked: Boolean(body.isAccountBlocked),
      });
      sendJson(res, 200, result);
      return true;
    }

    // 11. Painel Administrativo Corporativo — Controle Remoto de Todos os Dispositivos/IPs
    if (req.method === 'GET' && url.pathname === '/api/admin/ips') {
      if (!verifyCorporateAdminRequest(req)) {
        sendJson(res, 403, { error: 'Acesso administrativo corporativo não autorizado.' });
        return true;
      }
      const client = extractClientRequestInfo(req);
      const data = await listAllIpDevicesForAdmin(client.ip);
      sendJson(res, 200, data);
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/ips/action') {
      if (!verifyCorporateAdminRequest(req)) {
        sendJson(res, 403, { error: 'Acesso administrativo corporativo não autorizado.' });
        return true;
      }
      const body = await readJsonBody(req);
      const action = String(body.action || '') as AdminIpAction;
      const ip = String(body.ip || '');
      const outcome = await runAdminIpAction(ip, action);
      const client = extractClientRequestInfo(req);
      const data = await listAllIpDevicesForAdmin(client.ip);
      sendJson(res, outcome.ok ? 200 : 400, { ...outcome, ...data });
      return true;
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/policy') {
      if (!verifyCorporateAdminRequest(req)) {
        sendJson(res, 403, { error: 'Acesso administrativo corporativo não autorizado.' });
        return true;
      }
      const body = await readJsonBody(req);
      const saved = await saveGlobalQuotaPolicy(body.policy as Partial<QuotaPolicy>);
      sendJson(res, 200, { ok: true, policy: saved });
      return true;
    }

    sendJson(res, 404, { error: 'Endpoint não encontrado na API ViaIA.' });
    return true;
  } catch (err) {
    sendJson(res, 500, {
      error: 'Erro interno na camada de serviço ViaIA.',
      detail: err instanceof Error ? err.message : String(err),
    });
    return true;
  }
}
