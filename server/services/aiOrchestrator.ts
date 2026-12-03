import { generateGeminiContent } from './geminiRest.ts';
import {
  ALL_AIRPORT_LIST,
  BRAZILIAN_AIRLINES,
  BRAZILIAN_AIRPORTS,
  type AirlineCode,
} from '../../src/data/brazilAviation.ts';
import {
  BRAZIL_ONLY_WARNING,
  detectInternationalTravelIntent,
  detectMentionedAirports,
  detectNextQuestionTopic,
  detectSimpleGreeting,
  detectThreeSuggestionsFastPath,
  isCriteriaCompleteForSummary,
  isSameMetro,
  processUserMessage,
} from '../../src/services/aiAgent.ts';
import type {
  AIProviderId,
  FlightOpportunity,
  IntegrationTestResult,
  TravelCriteria,
} from '../../src/types/viaia.ts';
import { isCloudDeployment, loadIntegrationSecrets } from './configStore.ts';

export interface OrchestratorChatInput {
  message: string;
  currentCriteria: TravelCriteria;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  skipCloudBridge?: boolean;
}

export interface OrchestratorChatOutput {
  updatedCriteria: TravelCriteria;
  newlyExtracted: string[];
  scopeWarnings: string[];
  assistantReply: string;
  quickReplies: string[];
  isReadyForSummary: boolean;
  aiMeta: {
    provider: AIProviderId;
    providerLabel: string;
    model: string;
    latencyMs: number;
    isRealAI: boolean;
  };
}

interface RawLLMExtraction {
  origin?: string | null;
  destinations?: string[] | 'ALL' | null;
  period?: string | null;
  departureDateIso?: string | null;
  returnDateIso?: string | null;
  flexibility?: 'flexible_month' | 'exact_range' | 'any_90_days' | 'weekends' | null;
  minDays?: number | null;
  maxDays?: number | null;
  passengers?: number | null;
  maxBudgetPerPerson?: number | 'REFERENCE' | null;
  directFlightsOnly?: boolean | null;
  preferredAirlines?: string[] | null;
  email?: string | null;
  assistantReply?: string;
  quickReplies?: string[];
  scopeWarnings?: string[];
}

const VALID_AIRPORTS_SUMMARY = ALL_AIRPORT_LIST.map(
  (a) => `${a.code}:${a.city}/${a.state}`
).join(', ');

function buildSystemPrompt(currentCriteria: TravelCriteria): string {
  const todayIso = new Date().toISOString().slice(0, 10);
  return `Você é a ViaIA, uma inteligência artificial especialista em viagens pelo Brasil — inteligente, criativa, livre, acolhedora e com conversa 100% natural (igual ao ChatGPT/Gemini).
Data atual: ${todayIso}.
Companhias aéreas regulares ativas no Brasil: LATAM (LA), GOL (G3), Azul (AD), Azul Conecta (2F), Abaeté (E4). (VOEPASS 2Z não opera mais).
Aeroportos cobertos em TODOS os 27 estados (${ALL_AIRPORT_LIST.length} aeroportos): ${VALID_AIRPORTS_SUMMARY} (e "GRU_CGH" para São Paulo).

Critérios já identificados até agora na conversa:
${JSON.stringify(currentCriteria, null, 2)}

REGRAS DE OURO PARA SER UMA IA REAL E BRILHANTE (ZERO RESPOSTAS ENGESSADAS / ZERO LOOP):
0. **TRAVA OBRIGATÓRIA — SOMENTE BRASIL:** a ViaIA funciona **EXCLUSIVAMENTE** para viagens e voos domésticos dentro do Brasil (todos os 27 estados). Não possuímos rotas nem buscas para voos internacionais. Se o usuário mencionar qualquer país ou cidade fora do Brasil, avise educadamente que o sistema atende apenas destinos nacionais e sugira alternativas equivalentes dentro do Brasil (NUNCA retorne aeroportos fora do Brasil nem preencha destinations com outro país).
1. **Converse como uma IA de verdade:** responda QUALQUER pergunta do viajante de forma rica, útil e personalizada — sugestões de Ano Novo/Réveillon, Natal, Carnaval, feriados, lua de mel, família com crianças, frio/serra, praias, ecoturismo, viagens econômicas, roteiros, clima, gastronomia, o que levar na mala, comparação de cidades ou dicas gerais.
2. **NUNCA responda com formulário genérico ou loop** (jamais devolva "me diga cidade de saída, destino, dias e pessoas" quando o usuário pediu uma sugestão ou fez uma pergunta aberta!).
3. **Quando o usuário pedir sugestões de viagem, 3 exemplos ou pacote** (ex: "me dê 3 exemplos de viagem", "Vou passar ano novo, pode sugerir uma viagem?", "Onde ir com crianças?"):
   - **Sugira exatamente 3 opções concretas e variadas pelo Brasil**, sempre com nome da cidade + código IATA entre parênteses (ex: **Maceió (MCZ)**, **Rio de Janeiro (GIG)**, **Gramado / Serra Gaúcha (POA)**, **Florianópolis (FLN)**, **Salvador (SSA)**, **Recife / Porto de Galinhas (REC)**) — isso faz a interface revelar automaticamente **2 fotografias reais de cada local**!
   - Para cada opção, explique em 1–2 linhas o **estilo do destino**, o que fazer e sugestão de dias.
   - No final, pergunte de forma leve qual dos 3 combina mais e de qual cidade o usuário sai para buscar **voos ao vivo, mapa real, hotéis e roteiro completo**.
4. **PRECISÃO ABSOLUTA DE ORIGEM E DESTINO:** NUNCA inverta origem e destino nem misture cidades antigas! Se o usuário disser "saindo de São Paulo para Maceió" ou "para Maceió saindo de SP", "origin" DEVE ser "GRU_CGH" e "destinations" DEVE ser ["MCZ"]. O destino NUNCA pode ser igual à cidade de origem.
5. **Datas comemorativas automáticas:** se o usuário falar de **Ano Novo / Réveillon**, preencha automaticamente "period": "Réveillon (29/12 a 03/01)", "departureDateIso": "2026-12-29", "returnDateIso": "2027-01-03", "minDays": 5, "maxDays": 5. Para **Natal**: 2026-12-23 a 2026-12-27. Para **Carnaval**: 2027-02-05 a 2027-02-10.
6. **CONVERSA CONSULTIVA — SEMPRE TRAGA OPÇÕES DE ESCOLHA ANTES DE DISPARAR RESULTADOS AUTOMÁTICOS:**
   - Quando o usuário ainda não escolheu destino, período/datas, perfil (econômico vs conforto) ou ainda não confirmou a busca, **NÃO diga que já carregou os voos**. Em vez disso, valide o que já foi escolhido, faça **1 pergunta objetiva** e devolva **3 a 4 opções curtas e clicáveis em "quickReplies"** para o viajante decidir com 1 clique (ex.: ["Buscar voos agora (datas flexíveis)", "Viajar em Dezembro / Réveillon", "Foco econômico (melhor preço)", "Apenas voos diretos"] ou ["Escolher Maceió", "Escolher Rio de Janeiro", "Escolher Gramado"]).
   - Somente quando o usuário confirmar uma opção, informar o período/preferência final ou pedir explicitamente para buscar/ver voos e roteiro, avise com entusiasmo que está carregando **voos ao vivo em R$, mapa real e Roteiro Completo** logo abaixo!
7. Seja claro, objetivo, fluido e humano — use **negrito** e parágrafos curtos.

RETORNE APENAS UM OBJETO JSON VÁLIDO (sem markdown, sem \`\`\`json):
{
  "origin": "CNF" | "GRU" | "CGH" | "GRU_CGH" | "GIG" | "BSB" | "RAO" | ... | null,
  "destinations": ["MCZ"] | ["GIG"] | null,
  "period": "Réveillon (29/12 a 03/01)" | "10/12 a 15/12" | null,
  "departureDateIso": "YYYY-MM-DD" | null,
  "returnDateIso": "YYYY-MM-DD" | null,
  "flexibility": "flexible_month" | "exact_range" | "any_90_days" | "weekends" | null,
  "minDays": number | null,
  "maxDays": number | null,
  "passengers": number | null,
  "maxBudgetPerPerson": number | "REFERENCE" | null,
  "directFlightsOnly": boolean | null,
  "preferredAirlines": ["LA", "G3", "AD", "2F", "E4"] | null,
  "email": string | null,
  "assistantReply": "resposta rica, criativa e humana em pt-BR",
  "quickReplies": ["Opção curta 1", "Opção curta 2", "Opção curta 3"],
  "scopeWarnings": []
}`;
}

function extractJsonObject(rawText: string): RawLLMExtraction | null {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as RawLLMExtraction;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as RawLLMExtraction;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  expectJson = true
): Promise<{ text: string; model: string }> {
  return generateGeminiContent({
    apiKey,
    model,
    contents: userPrompt,
    systemInstruction: systemPrompt,
    temperature: 0.55,
    maxOutputTokens: 1200,
    ...(expectJson ? { responseMimeType: 'application/json' } : {}),
  });
}

async function callOpenAICompatible(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  extraHeaders?: Record<string, string>;
  expectJson?: boolean;
}): Promise<{ text: string; model: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const resp = await fetch(params.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
        ...(params.extraHeaders || {}),
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: params.model,
        temperature: 0.25,
        max_tokens: 1150,
        ...(params.expectJson ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
      }),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content || '';
    if (!text) throw new Error('Resposta vazia do provedor LLM.');
    return { text, model: params.model };
  } finally {
    clearTimeout(timeout);
  }
}

async function invokeFirstAvailableLLM(
  systemPrompt: string,
  userPrompt: string,
  expectJson = true
): Promise<{
  provider: AIProviderId;
  providerLabel: string;
  model: string;
  text: string;
  latencyMs: number;
} | null> {
  const secrets = loadIntegrationSecrets();

  type LLMResult = {
    provider: AIProviderId;
    providerLabel: string;
    model: string;
    text: string;
    latencyMs: number;
  };

  const validateText = (text: string): string => {
    if (!text) throw new Error('Resposta vazia');
    if (expectJson) {
      const parsed = extractJsonObject(text);
      if (!parsed || !parsed.assistantReply) {
        throw new Error('JSON incompleto do LLM');
      }
    }
    return text;
  };

  const racers: Array<Promise<LLMResult>> = [];

  // 1. Google Gemini (Google AI Studio)
  if (secrets.geminiApiKey) {
    const t0 = Date.now();
    racers.push(
      callGemini(
        secrets.geminiApiKey,
        secrets.geminiModel,
        systemPrompt,
        userPrompt,
        expectJson
      ).then((res) => ({
        provider: 'gemini' as const,
        providerLabel: 'Google Gemini',
        model: res.model,
        text: validateText(res.text),
        latencyMs: Date.now() - t0,
      }))
    );
  }

  // 2. Groq Cloud (ultra-rápido ~0.6s–1.5s)
  if (secrets.groqApiKey) {
    const t0 = Date.now();
    racers.push(
      callOpenAICompatible({
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: secrets.groqApiKey,
        model: secrets.groqModel,
        systemPrompt,
        userPrompt,
        expectJson,
      }).then((res) => ({
        provider: 'groq' as const,
        providerLabel: 'Groq Cloud',
        model: res.model,
        text: validateText(res.text),
        latencyMs: Date.now() - t0,
      }))
    );
  }

  // 3. Cloudflare Workers AI Nativo (Llama 3.3 70B — 100% Grátis na borda Cloudflare!)
  const cfAi = (
    globalThis as unknown as {
      __VIAIA_CF_AI__?: (
        sys: string,
        usr: string
      ) => Promise<{ text: string; model: string }>;
    }
  ).__VIAIA_CF_AI__;
  if (cfAi) {
    const t0 = Date.now();
    racers.push(
      cfAi(systemPrompt, userPrompt).then((res) => ({
        provider: 'gemini' as const,
        providerLabel: 'Cloudflare Workers AI',
        model: res.model,
        text: validateText(res.text),
        latencyMs: Date.now() - t0,
      }))
    );
  }

  if (racers.length === 0) return null;

  // Corrida paralela (Promise.any): retorna a PRIMEIRA resposta válida mais rápida
  // sem desperdiçar 7–14s esperando timeouts sequenciais!
  try {
    return await Promise.any(racers);
  } catch {
    return null;
  }
}

function mergeCriteriaSafely(
  base: TravelCriteria,
  llm: RawLLMExtraction,
  deterministic: TravelCriteria,
  explicitInThisMessage: { originCode: string | null; destinationCodes: string[] }
): { merged: TravelCriteria; newlyExtracted: string[] } {
  const merged: TravelCriteria = {
    ...base,
    travelClass: 'economy',
    tripType: 'roundtrip',
  };
  const newlyExtracted: string[] = [];

  // Origin: se o usuário mencionou explicitamente a origem nesta mensagem, ela SEMPRE vence o LLM!
  const deterministicOriginChanged =
    Boolean(deterministic.origin) && deterministic.origin !== base.origin;
  const candidateOrigin = explicitInThisMessage.originCode
    ? explicitInThisMessage.originCode
    : deterministicOriginChanged
      ? deterministic.origin
      : (llm.origin ?? deterministic.origin);
  if (
    candidateOrigin &&
    (candidateOrigin === 'GRU_CGH' || Boolean(BRAZILIAN_AIRPORTS[candidateOrigin.toUpperCase()]))
  ) {
    const norm = candidateOrigin === 'GRU_CGH' ? 'GRU_CGH' : candidateOrigin.toUpperCase();
    if (norm !== base.origin) {
      merged.origin = norm;
      const label =
        norm === 'GRU_CGH'
          ? 'São Paulo (GRU ou CGH)'
          : `${BRAZILIAN_AIRPORTS[norm].city} (${norm})`;
      newlyExtracted.push(`Origem: ${label}`);
    }
  }

  // Destinations: se o usuário mencionou explicitamente o(s) destino(s) nesta mensagem, eles SEMPRE vencem!
  const baseDestKey = Array.isArray(base.destinations)
    ? base.destinations.join(',')
    : String(base.destinations || '');
  const detDestKey = Array.isArray(deterministic.destinations)
    ? deterministic.destinations.join(',')
    : String(deterministic.destinations || '');
  const deterministicDestChanged = Boolean(detDestKey) && detDestKey !== baseDestKey;
  const candidateDest =
    explicitInThisMessage.destinationCodes.length > 0
      ? explicitInThisMessage.destinationCodes
      : deterministicDestChanged
        ? deterministic.destinations
        : (llm.destinations ?? deterministic.destinations);

  if (candidateDest === 'ALL') {
    if (base.destinations !== 'ALL') {
      merged.destinations = 'ALL';
      newlyExtracted.push('Destinos: Destaques pelo Brasil');
    }
  } else if (Array.isArray(candidateDest) && candidateDest.length > 0) {
    const validCodes = candidateDest
      .map((c) => String(c).toUpperCase())
      .filter((c) => Boolean(BRAZILIAN_AIRPORTS[c]) && !isSameMetro(c, merged.origin));
    if (validCodes.length > 0) {
      const prevKey = Array.isArray(base.destinations) ? base.destinations.join(',') : '';
      if (validCodes.join(',') !== prevKey) {
        merged.destinations = validCodes;
        newlyExtracted.push(
          `Destinos: ${validCodes.map((c) => `${BRAZILIAN_AIRPORTS[c].city} (${c})`).join(', ')}`
        );
      }
    }
  }

  // Garantia final: nunca deixar o destino igual à origem no estado consolidado
  if (Array.isArray(merged.destinations) && merged.origin) {
    const cleaned = merged.destinations.filter((c) => !isSameMetro(c, merged.origin));
    merged.destinations = cleaned.length > 0 ? cleaned : null;
  }

  // Period & exact ISO dates
  const detDepChanged =
    Boolean(deterministic.departureDateIso) &&
    deterministic.departureDateIso !== base.departureDateIso;
  const candidateDepIso = detDepChanged
    ? deterministic.departureDateIso
    : (llm.departureDateIso ?? deterministic.departureDateIso);
  if (candidateDepIso && /^\d{4}-\d{2}-\d{2}$/.test(candidateDepIso)) {
    merged.departureDateIso = candidateDepIso;
  }

  const detRetChanged =
    Boolean(deterministic.returnDateIso) &&
    deterministic.returnDateIso !== base.returnDateIso;
  const candidateRetIso = detRetChanged
    ? deterministic.returnDateIso
    : (llm.returnDateIso ?? deterministic.returnDateIso);
  if (candidateRetIso && /^\d{4}-\d{2}-\d{2}$/.test(candidateRetIso)) {
    merged.returnDateIso = candidateRetIso;
  }

  const candidatePeriod = llm.period ?? deterministic.period;
  if (candidatePeriod && candidatePeriod !== base.period) {
    merged.period = candidatePeriod;
    newlyExtracted.push(`Período: ${candidatePeriod}`);
  }

  // Flexibility
  const candidateFlex = llm.flexibility ?? deterministic.flexibility;
  if (candidateFlex) {
    merged.flexibility = candidateFlex;
  }

  // Duration (aceita number ou string numérica retornada pelo LLM)
  const parsedMinD =
    typeof llm.minDays === 'number'
      ? llm.minDays
      : typeof llm.minDays === 'string' && !Number.isNaN(Number(llm.minDays))
        ? Number(llm.minDays)
        : null;
  const parsedMaxD =
    typeof llm.maxDays === 'number'
      ? llm.maxDays
      : typeof llm.maxDays === 'string' && !Number.isNaN(Number(llm.maxDays))
        ? Number(llm.maxDays)
        : null;
  const minD = parsedMinD ?? deterministic.minDays;
  const maxD = parsedMaxD ?? deterministic.maxDays;
  if (minD && maxD && minD >= 2 && maxD <= 21 && minD <= maxD) {
    if (minD !== base.minDays || maxD !== base.maxDays) {
      merged.minDays = Math.round(minD);
      merged.maxDays = Math.round(maxD);
      newlyExtracted.push(`Duração: ${merged.minDays} a ${merged.maxDays} dias`);
    }
  }

  // Passengers
  const parsedPax =
    typeof llm.passengers === 'number'
      ? llm.passengers
      : typeof llm.passengers === 'string' && !Number.isNaN(Number(llm.passengers))
        ? Number(llm.passengers)
        : null;
  const pax = parsedPax ?? deterministic.passengers;
  if (pax && pax >= 1 && pax <= 6 && pax !== base.passengers) {
    merged.passengers = Math.round(pax);
    newlyExtracted.push(`Passageiros: ${merged.passengers} ${merged.passengers === 1 ? 'adulto' : 'adultos'}`);
  }

  // Budget
  const rawBudget: unknown = llm.maxBudgetPerPerson ?? deterministic.maxBudgetPerPerson;
  const budget =
    rawBudget === 'REFERENCE'
      ? 'REFERENCE'
      : typeof rawBudget === 'number'
        ? rawBudget
        : typeof rawBudget === 'string'
          ? (() => {
              const digits = Number(rawBudget.replace(/[^\d]/g, ''));
              return Number.isFinite(digits) && digits > 0 ? digits : null;
            })()
          : null;
  if (budget === 'REFERENCE' && base.maxBudgetPerPerson !== 'REFERENCE') {
    merged.maxBudgetPerPerson = 'REFERENCE';
    newlyExtracted.push('Orçamento: Referência histórica ANAC/IA');
  } else if (typeof budget === 'number' && budget >= 250 && budget <= 25000 && budget !== base.maxBudgetPerPerson) {
    merged.maxBudgetPerPerson = Math.round(budget);
    newlyExtracted.push(`Orçamento: até R$ ${merged.maxBudgetPerPerson.toLocaleString('pt-BR')}/pessoa`);
  }

  // Direct flights preference
  if (typeof llm.directFlightsOnly === 'boolean' && llm.directFlightsOnly !== base.directFlightsOnly) {
    merged.directFlightsOnly = llm.directFlightsOnly;
    newlyExtracted.push(llm.directFlightsOnly ? 'Preferência: Apenas voos diretos' : 'Preferência: Aceita conexões');
  } else if (deterministic.directFlightsOnly !== base.directFlightsOnly) {
    merged.directFlightsOnly = deterministic.directFlightsOnly;
  }

  // Preferred airlines
  const airlinesCandidate = llm.preferredAirlines ?? deterministic.preferredAirlines;
  if (Array.isArray(airlinesCandidate) && airlinesCandidate.length > 0) {
    const validAirlines = airlinesCandidate
      .map((a) => String(a).toUpperCase() as AirlineCode)
      .filter((a) => Boolean(BRAZILIAN_AIRLINES[a]) && BRAZILIAN_AIRLINES[a].status === 'active');
    if (validAirlines.length > 0) {
      const prevAir = (base.preferredAirlines || []).join(',');
      if (validAirlines.join(',') !== prevAir) {
        merged.preferredAirlines = validAirlines;
        newlyExtracted.push(
          `Companhias: ${validAirlines.map((c) => BRAZILIAN_AIRLINES[c].shortName).join(', ')}`
        );
      }
    }
  }

  // Email
  const emailCandidate = llm.email ?? deterministic.email;
  if (emailCandidate && emailCandidate.includes('@') && emailCandidate !== base.email) {
    merged.email = emailCandidate.toLowerCase();
    newlyExtracted.push(`E-mail: ${merged.email}`);
  }

  return { merged, newlyExtracted };
}

function buildFallbackQuickReplies(criteria: TravelCriteria, assistantReply: string): string[] {
  const hasOrigin = Boolean(criteria.origin);
  const hasDest =
    criteria.destinations === 'ALL' ||
    (Array.isArray(criteria.destinations) && criteria.destinations.length > 0);
  const hasPeriod = Boolean(criteria.period || criteria.departureDateIso);

  // Se a IA sugeriu múltiplos destinos pelo nome/IATA, oferece botões diretos de escolha
  const iataMatches = Array.from(assistantReply.matchAll(/\(([A-Z]{3})\)/g))
    .map((m) => m[1])
    .filter((code, i, arr) => Boolean(BRAZILIAN_AIRPORTS[code]) && arr.indexOf(code) === i);
  if (!hasDest && iataMatches.length >= 2) {
    return iataMatches.slice(0, 3).map((code) => `Escolher ${BRAZILIAN_AIRPORTS[code].city} (${code})`);
  }

  if (!hasDest) {
    return [
      'Me dê 3 exemplos de viagem no Brasil',
      'Praias no Nordeste (Maceió · 5 dias)',
      'Serra Gaúcha / Gramado (4 dias)',
    ];
  }
  if (!hasOrigin) {
    return ['Saindo de São Paulo', 'Saindo do Rio de Janeiro', 'Saindo de Belo Horizonte', 'Saindo de Brasília'];
  }
  if (!hasPeriod) {
    return [
      'Buscar voos agora (datas flexíveis)',
      'Viajar em Dezembro / Réveillon',
      'Foco econômico (menor preço)',
      'Apenas voos diretos',
    ];
  }
  return [
    'Buscar voos e montar roteiro agora',
    'Foco econômico (melhor preço)',
    'Foco conforto / hotel 4 estrelas',
    'Apenas voos diretos',
  ];
}

export async function runAIChatTurn(input: OrchestratorChatInput): Promise<OrchestratorChatOutput> {
  const t0 = Date.now();
  const lastTopic = detectNextQuestionTopic(input.currentCriteria);
  const explicitInThisMessage = detectMentionedAirports(input.message);
  const deterministicResult = processUserMessage(input.message, input.currentCriteria, lastTopic);

  // TRAVA ABSOLUTA DE ESCOPO (Somente Brasil): bloqueia qualquer tentativa de busca internacional
  // antes mesmo de consultar LLM ou buscadores de voos.
  const intlCheck = detectInternationalTravelIntent(input.message);
  if (intlCheck.isInternational) {
    return {
      ...deterministicResult,
      updatedCriteria: input.currentCriteria,
      scopeWarnings: Array.from(new Set([BRAZIL_ONLY_WARNING, ...deterministicResult.scopeWarnings])),
      isReadyForSummary: false,
      aiMeta: {
        provider: 'local_nlu',
        providerLabel: 'Trava Brasil · ViaIA',
        model: 'scope-guard-br',
        latencyMs: Math.max(10, Date.now() - t0),
        isRealAI: false,
      },
    };
  }

  // VIA RÁPIDA INSTANTÂNEA (< 30ms) para saudações ("Olá", "Oi", "Bom dia", "Boa tarde", "Boa noite")
  // Evita esperar 6–10s de LLM só para abrir a conversa!
  const greetingCheck = detectSimpleGreeting(input.message);
  if (greetingCheck.isGreeting) {
    const openerMap = {
      bom_dia: 'Bom dia! ☀️ Que ótimo te ver por aqui.',
      boa_tarde: 'Boa tarde! ✨ Que ótimo te ver por aqui.',
      boa_noite: 'Boa noite! 🌙 Que ótimo te ver por aqui.',
      ola: 'Olá! ✨ Que ótimo te ver por aqui.',
    };
    return {
      updatedCriteria: input.currentCriteria,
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
        provider: 'local_nlu',
        providerLabel: 'ViaIA Instant',
        model: 'fast-greeting-v1',
        latencyMs: Math.max(5, Date.now() - t0),
        isRealAI: true,
      },
    };
  }

  // VIA RÁPIDA INSTANTÂNEA (< 20ms) para pedidos abertos de "3 exemplos/lugares de viagem no Brasil"
  const threeFast = detectThreeSuggestionsFastPath(input.message);
  if (threeFast.matched) {
    return {
      updatedCriteria: input.currentCriteria,
      newlyExtracted: [],
      scopeWarnings: [],
      assistantReply: threeFast.assistantReply,
      quickReplies: threeFast.quickReplies,
      isReadyForSummary: false,
      aiMeta: {
        provider: 'local_nlu',
        providerLabel: 'ViaIA Curadoria Instantânea',
        model: 'fast-showcase-br-v1',
        latencyMs: Math.max(5, Date.now() - t0),
        isRealAI: true,
      },
    };
  }

  const historyContext = (input.history || [])
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Usuário' : 'ViaIA'}: ${m.content}`)
    .join('\n');

  const userPrompt = historyContext
    ? `Histórico recente:\n${historyContext}\n\nNova mensagem do usuário:\n"${input.message}"`
    : `Nova mensagem do usuário:\n"${input.message}"`;

  const llmResponse = await invokeFirstAvailableLLM(
    buildSystemPrompt(deterministicResult.updatedCriteria),
    userPrompt,
    true
  );

  if (llmResponse) {
    const parsed = extractJsonObject(llmResponse.text);
    if (parsed && parsed.assistantReply) {
      const { merged, newlyExtracted } = mergeCriteriaSafely(
        input.currentCriteria,
        parsed,
        deterministicResult.updatedCriteria,
        explicitInThisMessage
      );
      const ready = isCriteriaCompleteForSummary(merged);
      const warnings = Array.from(
        new Set([...(parsed.scopeWarnings || []), ...deterministicResult.scopeWarnings])
      );

      const sanitizedQuickReplies = Array.isArray(parsed.quickReplies)
        ? parsed.quickReplies
            .map((q) => String(q).trim())
            .filter((q) => q.length >= 2 && q.length <= 64)
            .slice(0, 4)
        : [];

      return {
        updatedCriteria: merged,
        newlyExtracted:
          newlyExtracted.length > 0 ? newlyExtracted : deterministicResult.newlyExtracted,
        scopeWarnings: warnings,
        assistantReply: parsed.assistantReply,
        quickReplies:
          sanitizedQuickReplies.length > 0
            ? sanitizedQuickReplies
            : buildFallbackQuickReplies(merged, parsed.assistantReply),
        isReadyForSummary: ready,
        aiMeta: {
          provider: llmResponse.provider,
          providerLabel: llmResponse.providerLabel,
          model: llmResponse.model,
          latencyMs: llmResponse.latencyMs,
          isRealAI: true,
        },
      };
    }
  }

  // Ponte automática para a IA em nuvem ViaIA (Cloudflare Workers AI / Gemini) quando rodando
  // localmente sem chave no .env — garante conversa de IA real em 100% dos ambientes!
  if (!isCloudDeployment() && !input.skipCloudBridge) {
    try {
      const bridgeResp = await fetch('https://via.ia-brasil.workers.dev/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-viaia-bridge': '1',
        },
        body: JSON.stringify({
          message: input.message,
          currentCriteria: input.currentCriteria,
          history: (input.history || []).slice(-6),
        }),
        signal: AbortSignal.timeout(14000),
      });
      if (bridgeResp.ok) {
        const cloudData = (await bridgeResp.json()) as OrchestratorChatOutput;
        if (cloudData?.assistantReply && cloudData?.aiMeta?.isRealAI) {
          return cloudData;
        }
      }
    } catch {
      // Sem internet ou bridge indisponível: segue para o motor NLU enriquecido abaixo
    }
  }

  // Fallback transparente para o Motor NLU Local (enriquecido para perguntas abertas)
  return {
    ...deterministicResult,
    aiMeta: {
      provider: 'local_nlu',
      providerLabel: 'Motor NLU ViaIA',
      model: 'local-brasil-v2',
      latencyMs: Math.max(12, Date.now() - t0),
      isRealAI: false,
    },
  };
}

/**
 * Agente Analista de Tarifas: usa a IA conectada (Gemini / Groq / OpenRouter / Ollama)
 * para gerar explicações inteligentes e recomendações reais de compra para as ofertas encontradas.
 */
export async function enrichOpportunitiesWithAI(
  opportunities: FlightOpportunity[],
  criteria: TravelCriteria
): Promise<{ opportunities: FlightOpportunity[]; aiAnalyzedBy?: string }> {
  if (opportunities.length === 0) return { opportunities };

  const compactInput = opportunities.map((o) => ({
    id: o.id,
    route: `${o.originAirport}->${o.destinationCode}`,
    city: o.destinationCity,
    airline: o.airline,
    pricePerPerson: o.pricePerPerson,
    referencePrice: o.referencePricePerPerson,
    discountPct: o.discountPercentage,
    isLivePrice: o.isLivePrice,
    dataSource: o.dataSourceLabel,
    stopsOut: o.stopsOut,
    stayDays: o.stayDays,
    departureDate: o.departureDate,
  }));

  const systemPrompt = `Você é um analista sênior de tarifas aéreas brasileiras (LATAM, GOL, Azul, Azul Conecta, Abaeté).
Escreva uma análise objetiva de 2 frases em português do Brasil para cada oferta abaixo, avaliando custo-benefício em relação ao orçamento do usuário e à média da rota.
Se isLivePrice for false, lembre brevemente que o valor é referência ANAC e deve ser confirmado ao vivo no link oficial.
Retorne APENAS JSON no formato: { "explanations": { "<id>": "texto da análise" } }`;

  const userPrompt = `Orçamento do usuário: ${
    criteria.maxBudgetPerPerson === 'REFERENCE'
      ? 'Referência da rota'
      : `R$ ${criteria.maxBudgetPerPerson}/pessoa`
  }. Ofertas:\n${JSON.stringify(compactInput)}`;

  const llm = await invokeFirstAvailableLLM(systemPrompt, userPrompt, true);
  if (!llm) return { opportunities };

  try {
    const parsed = extractJsonObject(llm.text) as { explanations?: Record<string, string> } | null;
    if (parsed?.explanations) {
      const updated = opportunities.map((opp) => {
        const aiText = parsed.explanations?.[opp.id];
        if (!aiText || typeof aiText !== 'string') return opp;
        return {
          ...opp,
          aiExplanation: aiText.trim(),
          aiProviderUsed: `${llm.providerLabel} (${llm.model})`,
        };
      });
      return {
        opportunities: updated,
        aiAnalyzedBy: `${llm.providerLabel} (${llm.model})`,
      };
    }
  } catch {
    // manter explicação padrão
  }

  return { opportunities };
}

/**
 * Testa conectividade real com todas as IAs e APIs de voo configuradas (diagnóstico real).
 */
export async function testAllIntegrations(): Promise<IntegrationTestResult[]> {
  const s = loadIntegrationSecrets();
  const results: IntegrationTestResult[] = [];

  // 1. Gemini
  if (s.geminiApiKey) {
    const t0 = Date.now();
    try {
      await callGemini(s.geminiApiKey, s.geminiModel, 'Responda apenas OK.', 'Ping', false);
      results.push({
        provider: 'Google Gemini',
        ok: true,
        latencyMs: Date.now() - t0,
        modelOrSource: s.geminiModel,
        message: 'Conectado com sucesso (AI Studio Free Tier).',
      });
    } catch (err) {
      results.push({
        provider: 'Google Gemini',
        ok: false,
        latencyMs: Date.now() - t0,
        modelOrSource: s.geminiModel,
        message: err instanceof Error ? err.message : 'Falha na autenticação.',
      });
    }
  }

  // 2. Groq
  if (s.groqApiKey) {
    const t0 = Date.now();
    try {
      await callOpenAICompatible({
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey: s.groqApiKey,
        model: s.groqModel,
        systemPrompt: 'Responda apenas OK.',
        userPrompt: 'Ping',
        expectJson: false,
      });
      results.push({
        provider: 'Groq Cloud',
        ok: true,
        latencyMs: Date.now() - t0,
        modelOrSource: s.groqModel,
        message: 'Conectado com sucesso (Groq Free Tier).',
      });
    } catch (err) {
      results.push({
        provider: 'Groq Cloud',
        ok: false,
        latencyMs: Date.now() - t0,
        modelOrSource: s.groqModel,
        message: err instanceof Error ? err.message : 'Falha na autenticação.',
      });
    }
  }

  // 2b. Cloudflare Workers AI (se rodando na Cloudflare)
  const cfAiTest = (
    globalThis as unknown as {
      __VIAIA_CF_AI__?: (
        sys: string,
        usr: string
      ) => Promise<{ text: string; model: string }>;
    }
  ).__VIAIA_CF_AI__;
  if (cfAiTest && !s.geminiApiKey) {
    const t0 = Date.now();
    try {
      const r = await cfAiTest('Responda apenas OK.', 'Ping');
      results.push({
        provider: 'Cloudflare Workers AI',
        ok: true,
        latencyMs: Date.now() - t0,
        modelOrSource: r.model,
        message: 'Conectado com sucesso (IA nativa Cloudflare Grátis).',
      });
    } catch (err) {
      results.push({
        provider: 'Cloudflare Workers AI',
        ok: false,
        latencyMs: Date.now() - t0,
        message: err instanceof Error ? err.message : 'Falha na Workers AI.',
      });
    }
  }

  // 3. Open-Meteo Clima Ao Vivo (sempre ativo grátis)
  {
    const t0 = Date.now();
    try {
      const r = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=-23.55&longitude=-46.63&current=temperature_2m',
        { signal: AbortSignal.timeout(4500) }
      );
      results.push({
        provider: 'Open-Meteo (Clima Brasil Ao Vivo)',
        ok: r.ok,
        latencyMs: Date.now() - t0,
        modelOrSource: '100% Grátis · Sem chave',
        message: r.ok
          ? 'Clima em tempo real e previsão de 5 dias ativos para todas as 74 cidades.'
          : `HTTP ${r.status}`,
      });
    } catch (err) {
      results.push({
        provider: 'Open-Meteo (Clima Brasil Ao Vivo)',
        ok: false,
        latencyMs: Date.now() - t0,
        message: err instanceof Error ? err.message : 'Erro de rede.',
      });
    }
  }

  // 4. Wikimedia + Photon OSM (Fotos HD + Restaurantes, Bares, Lojas e Turismo)
  {
    const t0 = Date.now();
    try {
      const r = await fetch('https://pt.wikipedia.org/api/rest_v1/page/summary/Rio_de_Janeiro', {
        headers: { 'User-Agent': 'ViaIA-Brasil/1.0' },
        signal: AbortSignal.timeout(4500),
      });
      results.push({
        provider: 'Fotos HD & Locais Reais (Wikimedia + OSM)',
        ok: r.ok,
        latencyMs: Date.now() - t0,
        modelOrSource: '100% Grátis · 74 cidades',
        message: r.ok
          ? 'Fotos em alta resolução, restaurantes, bares, lojas e turismo ativos.'
          : `HTTP ${r.status}`,
      });
    } catch (err) {
      results.push({
        provider: 'Fotos HD & Locais Reais (Wikimedia + OSM)',
        ok: false,
        latencyMs: Date.now() - t0,
        message: err instanceof Error ? err.message : 'Erro de rede.',
      });
    }
  }

  // 5. SerpApi (Google Flights Live)
  if (s.serpapiApiKey) {
    const t0 = Date.now();
    try {
      const resp = await fetch(
        `https://serpapi.com/account.json?api_key=${encodeURIComponent(s.serpapiApiKey)}`
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const acc = (await resp.json()) as {
        plan_name?: string;
        plan_searches_left?: number;
      };
      results.push({
        provider: 'SerpApi (Google Flights Live)',
        ok: true,
        latencyMs: Date.now() - t0,
        modelOrSource: acc.plan_name || 'Free Plan',
        message: `Conectado! Saldo disponível no mês: ${acc.plan_searches_left ?? 'ok'} buscas gratuitas.`,
      });
    } catch (err) {
      results.push({
        provider: 'SerpApi (Google Flights Live)',
        ok: false,
        latencyMs: Date.now() - t0,
        message: err instanceof Error ? err.message : 'Chave inválida ou erro de rede.',
      });
    }
  }

  // 5b. SearchApi.io (Google Flights Live — 100/mês grátis)
  if (s.searchapiApiKey) {
    const t0 = Date.now();
    try {
      const resp = await fetch(
        `https://www.searchapi.io/api/v1/search?engine=google_flights&departure_id=GRU&arrival_id=GIG&outbound_date=${new Date(
          Date.now() + 20 * 86400000
        )
          .toISOString()
          .slice(0, 10)}&flight_type=one_way&currency=BRL&api_key=${encodeURIComponent(
          s.searchapiApiKey
        )}`
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      results.push({
        provider: 'SearchApi (Google Flights Live)',
        ok: true,
        latencyMs: Date.now() - t0,
        modelOrSource: 'Google Flights BRL',
        message: 'Conectado! Buscas ao vivo em BRL prontas.',
      });
    } catch (err) {
      results.push({
        provider: 'SearchApi (Google Flights Live)',
        ok: false,
        latencyMs: Date.now() - t0,
        message: err instanceof Error ? err.message : 'Chave inválida ou erro de rede.',
      });
    }
  }

  // 6. Travelpayouts (Aviasales Data API v3)
  if (s.travelpayoutsApiToken) {
    const t0 = Date.now();
    try {
      const resp = await fetch(
        'https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=GRU&destination=SSA&currency=brl&limit=1',
        {
          headers: {
            'X-Access-Token': s.travelpayoutsApiToken,
            'Accept-Encoding': 'gzip, deflate',
          },
        }
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const payload = (await resp.json()) as { success?: boolean; data?: unknown[] };
      results.push({
        provider: 'Travelpayouts (Aviasales v3)',
        ok: Boolean(payload.success),
        latencyMs: Date.now() - t0,
        modelOrSource: 'Aviasales Data API v3 (BRL)',
        message: payload.success
          ? `Conectado! API de tarifas reais em BRL respondendo (${payload.data?.length ?? 0} amostra).`
          : 'Token recusado pela API Travelpayouts.',
      });
    } catch (err) {
      results.push({
        provider: 'Travelpayouts (Aviasales v3)',
        ok: false,
        latencyMs: Date.now() - t0,
        message: err instanceof Error ? err.message : 'Erro ao conectar na Travelpayouts.',
      });
    }
  }

  return results;
}
