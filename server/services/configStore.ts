import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AIProviderId, IntegrationsPublicStatus } from '../../src/types/viaia.ts';

export interface ViaIAIntegrationSecrets {
  geminiApiKey: string;
  geminiModel: string;
  groqApiKey: string;
  groqModel: string;
  openrouterApiKey: string;
  openrouterModel: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  serpapiApiKey: string;
  searchapiApiKey: string;
  travelpayoutsApiToken: string;
}

const IS_CLOUDFLARE_WORKER =
  typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

const IS_SERVERLESS = Boolean(
  IS_CLOUDFLARE_WORKER ||
    process.env.VERCEL ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NETLIFY ||
    process.env.CLOUDFLARE_WORKER
);

function safeResolvePath(...segments: string[]): string {
  try {
    return path.resolve(process.cwd(), ...segments);
  } catch {
    return `/tmp/${segments.join('/')}`;
  }
}

const DATA_DIR = IS_CLOUDFLARE_WORKER
  ? '/tmp/viaia-data'
  : IS_SERVERLESS
    ? path.join(os.tmpdir(), 'viaia-data')
    : safeResolvePath('server', 'data');

const INTEGRATIONS_FILE = path.join(DATA_DIR, 'viaia-integrations.json');
const DOTENV_FILE = IS_CLOUDFLARE_WORKER ? '' : safeResolvePath('.env');

// Fallback em memória para ambientes serverless onde disco pode ser efêmero
let memoryConfigOverlay: Partial<ViaIAIntegrationSecrets> = {};

function parseDotEnvFile(): Record<string, string> {
  const result: Record<string, string> = {};
  if (IS_SERVERLESS || !DOTENV_FILE) return result;
  try {
    if (!fs.existsSync(DOTENV_FILE)) return result;
  } catch {
    return result;
  }

  try {
    const content = fs.readFileSync(DOTENV_FILE, 'utf-8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key) result[key] = value;
    }
  } catch {
    // ignore malformed .env
  }
  return result;
}

function readPersistedConfig(): Partial<ViaIAIntegrationSecrets> {
  try {
    if (fs.existsSync(INTEGRATIONS_FILE)) {
      const parsed = JSON.parse(
        fs.readFileSync(INTEGRATIONS_FILE, 'utf-8')
      ) as Partial<ViaIAIntegrationSecrets>;
      return { ...parsed, ...memoryConfigOverlay };
    }
  } catch {
    // fallback para memória
  }
  return { ...memoryConfigOverlay };
}

export function isCloudDeployment(): boolean {
  return Boolean(
    IS_SERVERLESS ||
      process.env.CLOUDFLARE_WORKER ||
      process.env.RENDER ||
      process.env.RAILWAY_ENVIRONMENT
  );
}

export function isAdminPinRequired(): boolean {
  return Boolean(process.env.VIAIA_ADMIN_PIN?.trim());
}

export function verifyAdminPin(providedPin: string | undefined): boolean {
  const expected = process.env.VIAIA_ADMIN_PIN?.trim();
  if (!expected) return true;
  return Boolean(providedPin && providedPin.trim() === expected);
}

export function loadIntegrationSecrets(): ViaIAIntegrationSecrets {
  const dotenvVars = parseDotEnvFile();
  const saved = readPersistedConfig();
  const env = (key: string): string => process.env[key] || dotenvVars[key] || '';

  const defaultGeminiModel = process.env.GOOGLE_GEMINI_BASE_URL
    ? 'gemini-3.1-flash-lite'
    : 'gemini-3.8-flash';

  return {
    geminiApiKey: (saved.geminiApiKey || env('GEMINI_API_KEY')).trim(),
    geminiModel: (saved.geminiModel || env('GEMINI_MODEL') || defaultGeminiModel).trim(),
    groqApiKey: (saved.groqApiKey || env('GROQ_API_KEY')).trim(),
    groqModel: (saved.groqModel || env('GROQ_MODEL') || 'openai/gpt-oss-120b').trim(),
    openrouterApiKey: (saved.openrouterApiKey || env('OPENROUTER_API_KEY')).trim(),
    openrouterModel: (
      saved.openrouterModel ||
      env('OPENROUTER_MODEL') ||
      'meta-llama/llama-3.3-70b-instruct:free'
    ).trim(),
    ollamaBaseUrl: (saved.ollamaBaseUrl || env('OLLAMA_BASE_URL') || 'http://localhost:11434')
      .trim()
      .replace(/\/+$/, ''),
    ollamaModel: (saved.ollamaModel || env('OLLAMA_MODEL') || 'llama3.2').trim(),
    serpapiApiKey: (saved.serpapiApiKey || env('SERPAPI_API_KEY')).trim(),
    searchapiApiKey: (saved.searchapiApiKey || env('SEARCHAPI_API_KEY')).trim(),
    travelpayoutsApiToken: (saved.travelpayoutsApiToken || env('TRAVELPAYOUTS_API_TOKEN')).trim(),
  };
}

export function saveIntegrationSecrets(
  patch: Partial<ViaIAIntegrationSecrets>
): ViaIAIntegrationSecrets {
  const current = readPersistedConfig();
  const next: Partial<ViaIAIntegrationSecrets> = { ...current };

  const assignIfProvided = <K extends keyof ViaIAIntegrationSecrets>(key: K) => {
    const val = patch[key];
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.includes('••••')) return;
      next[key] = trimmed as ViaIAIntegrationSecrets[K];
    }
  };

  assignIfProvided('geminiApiKey');
  assignIfProvided('geminiModel');
  assignIfProvided('groqApiKey');
  assignIfProvided('groqModel');
  assignIfProvided('openrouterApiKey');
  assignIfProvided('openrouterModel');
  assignIfProvided('ollamaBaseUrl');
  assignIfProvided('ollamaModel');
  assignIfProvided('serpapiApiKey');
  assignIfProvided('searchapiApiKey');
  assignIfProvided('travelpayoutsApiToken');

  memoryConfigOverlay = { ...next };

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(INTEGRATIONS_FILE, JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // Em ambientes read-only, mantém no overlay em memória sem lançar EROFS
  }

  return loadIntegrationSecrets();
}

export function maskSecret(value: string): string {
  if (!value) return '';
  if (value.length <= 8) return '••••••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

export async function probeOllamaLocal(baseUrl: string): Promise<{
  online: boolean;
  models: string[];
}> {
  // Em ambiente de nuvem pública (Vercel/Render), pular probe de localhost para resposta instantânea
  if (!baseUrl || (isCloudDeployment() && baseUrl.includes('localhost'))) {
    return { online: false, models: [] };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 800);
  try {
    const resp = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    if (!resp.ok) return { online: false, models: [] };
    const data = (await resp.json()) as { models?: Array<{ name?: string }> };
    const models = (data.models || [])
      .map((m) => m.name)
      .filter((n): n is string => Boolean(n));
    return { online: true, models };
  } catch {
    return { online: false, models: [] };
  } finally {
    clearTimeout(timeout);
  }
}

export async function getPublicIntegrationsStatus(
  cacheEntriesCount = 0
): Promise<IntegrationsPublicStatus> {
  const s = loadIntegrationSecrets();

  const activeChain: string[] = [];
  let primaryProvider: AIProviderId = 'local_nlu';

  if (s.geminiApiKey) {
    activeChain.push(`Google Gemini (${s.geminiModel})`);
    if (primaryProvider === 'local_nlu') primaryProvider = 'gemini';
  }
  if (s.groqApiKey) {
    activeChain.push(`Groq (${s.groqModel})`);
    if (primaryProvider === 'local_nlu') primaryProvider = 'groq';
  }
  activeChain.push('Motor NLU ViaIA (Fallback Local)');

  const hasLiveFlights = true;

  return {
    ai: {
      activeChain,
      primaryProvider,
      providers: {
        gemini: {
          configured: Boolean(s.geminiApiKey),
          maskedKey: maskSecret(s.geminiApiKey),
          model: s.geminiModel,
          freeTier: '100% grátis no Google AI Studio / Netlify AI Gateway',
          signupUrl: 'https://aistudio.google.com/apikey',
        },
        groq: {
          configured: Boolean(s.groqApiKey),
          maskedKey: maskSecret(s.groqApiKey),
          model: s.groqModel,
          freeTier: '100% grátis (Llama 3.3 70B · ~30 RPM · sem cartão)',
          signupUrl: 'https://console.groq.com/keys',
        },
      },
    },
    flights: {
      mode: hasLiveFlights ? 'LIVE_MULTI_API' : 'LIVE_LINKS_ONLY',
      providers: {
        serpapi: {
          configured: Boolean(s.serpapiApiKey),
          maskedKey: maskSecret(s.serpapiApiKey),
          freeTier: '250 buscas/mês GRÁTIS no Google Flights & Hotels Live (sem cartão)',
          signupUrl: 'https://serpapi.com/users/sign_up',
        },
        searchapi: {
          configured: Boolean(s.searchapiApiKey),
          maskedKey: maskSecret(s.searchapiApiKey),
          freeTier: '100 buscas/mês GRÁTIS no Google Flights Live (sem cartão)',
          signupUrl: 'https://www.searchapi.io/users/sign_up',
        },
        travelpayouts: {
          configured: Boolean(s.travelpayoutsApiToken),
          maskedKey: maskSecret(s.travelpayoutsApiToken),
          freeTier: '100% GRÁTIS · até 600 req/min (Aviasales Data API v3 em BRL)',
          signupUrl: 'https://www.travelpayouts.com/programs/100/tools/api',
        },
      },
    },
    cacheEntries: cacheEntriesCount,
  };
}
