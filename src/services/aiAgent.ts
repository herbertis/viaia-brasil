import {
  ALL_AIRPORT_LIST,
  BRAZILIAN_AIRLINES,
  BRAZILIAN_AIRPORTS,
  type AirlineCode,
} from '../data/brazilAviation.ts';
import type { TravelCriteria } from '../types/viaia.ts';

export interface AgentTurnResponse {
  updatedCriteria: TravelCriteria;
  newlyExtracted: string[];
  scopeWarnings: string[];
  assistantReply: string;
  quickReplies: string[];
  isReadyForSummary: boolean;
}

export function createInitialCriteria(): TravelCriteria {
  return {
    origin: null,
    destinations: null,
    period: null,
    departureDateIso: null,
    returnDateIso: null,
    flexibility: null,
    minDays: null,
    maxDays: null,
    passengers: null,
    maxBudgetPerPerson: null,
    directFlightsOnly: false,
    preferredAirlines: [],
    travelClass: 'economy',
    tripType: 'roundtrip',
    email: null,
    consentGiven: false,
  };
}

export function isCriteriaCompleteForSummary(c: TravelCriteria): boolean {
  return Boolean(
    c.origin &&
      c.destinations &&
      (c.destinations === 'ALL' || c.destinations.length > 0) &&
      c.minDays &&
      c.maxDays &&
      c.passengers
  );
}

function normalizePt(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const INTERNATIONAL_TERMS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(internacional|internacionais|exterior|fora do brasil|outro pais|outros paises|viagem internacional|voo internacional|voos internacionais)\b/, label: 'destino internacional' },
  { pattern: /\b(estados unidos|eua|usa|miami|orlando|nova york|new york|las vegas|los angeles|san francisco|chicago|boston|disney|california|texas|hawai|havai)\b/, label: 'Estados Unidos' },
  { pattern: /\b(europa|portugal|lisboa|faro|madeira|acores|espanha|madrid|madri|barcelona|sevilha|franca|paris|nice|lyon|italia|roma|milao|veneza|florenca|napoles|inglaterra|reino unido|londres|escocia|irlanda|dublin|alemanha|berlim|munique|frankfurt|suica|zurique|genebra|holanda|amsterda|amsterdam|belgica|bruxelas|austria|viena|grecia|atenas|santorini|croacia|polonia|republica tcheca|praga|hungria|budapeste|noruega|suecia|dinamarca|finlandia|islandia|russia|moscou)\b/, label: 'Europa' },
  { pattern: /\b(argentina|buenos aires|bariloche|mendoza|ushuaia|el calafate|cordoba|salta|chile|santiago|atacama|valparaiso|vina del mar|patagonia|uruguai|montevideu|montevideo|punta del este|colonia del sacramento|paraguai|assuncao|asuncion|ciudad del este|peru|lima|cusco|cuzco|machu picchu|colombia|bogota|cartagena|medellin|san andres|bolivia|la paz|uyuni|equador|quito|galapagos|venezuela|caracas)\b/, label: 'América do Sul (internacional)' },
  { pattern: /\b(mexico|cancun|cidade do mexico|riviera maya|tulum|playa del carmen|punta cana|republica dominicana|caribe|aruba|curacao|cuba|havana|jamaica|bahamas|panama|costa rica)\b/, label: 'Caribe / América Central / México' },
  { pattern: /\b(canada|toronto|vancouver|montreal|quebec)\b/, label: 'Canadá' },
  { pattern: /\b(japao|toquio|tokyo|osaka|kyoto|china|pequim|xangai|coreia do sul|seul|tailandia|bangkok|phuket|indonesia|bali|singapura|cingapura|india|vietna|dubai|abu dhabi|emirados arabes|catar|doha|turquia|istambul|egito|cairo|marrocos|marrakech|africa do sul|cidade do cabo|joanesburgo|australia|sydney|melbourne|nova zelandia|auckland|maldivas)\b/, label: 'destino internacional' },
  { pattern: /\b(lis|opo|mad|bcn|cdg|ory|lhr|lgw|fco|mxp|fra|muc|ams|zrh|mia|mco|fll|jfk|ewr|lax|las|sfo|yyz|yvr|cun|mex|puj|eze|aep|brc|scl|mvd|asu|lim|cuz|bog|ctg|pty|dxb|doh|ist|nrt|hnd|icn|sin|bkk|syd|jnb|cpt)\b/, label: 'aeroporto internacional' },
];

export function detectInternationalTravelIntent(rawMessage: string): {
  isInternational: boolean;
  matchedPlace: string | null;
} {
  let cleaned = normalizePt(rawMessage);
  // Remove cidades brasileiras que contêm palavras homônimas ("Porto Alegre", "Porto Seguro", "Porto Velho", "Porto de Galinhas")
  cleaned = cleaned
    .replace(/\bporto\s+(alegre|seguro|velho|de\s+galinhas|nacional|belo|feliz)\b/g, ' ')
    .replace(/\bnova\s+(iguacu|friburgo|hamburgo|lima|petropolis)\b/g, ' ');

  for (const entry of INTERNATIONAL_TERMS) {
    if (entry.pattern.test(cleaned)) {
      return { isInternational: true, matchedPlace: entry.label };
    }
  }

  // Checar "para o Porto" / "ir ao Porto" (Portugal) depois de remover cidades brasileiras com "Porto ..."
  if (/\b(?:para o|pro|ir ao|visitar o|voo para o)\s+porto\b/.test(cleaned)) {
    return { isInternational: true, matchedPlace: 'Portugal (Porto)' };
  }

  return { isInternational: false, matchedPlace: null };
}

export const BRAZIL_ONLY_WARNING =
  'A ViaIA funciona exclusivamente para viagens e voos domésticos dentro do Brasil (todos os 27 estados). Ainda não oferecemos rotas nem buscas para voos internacionais.';

// Índice de aliases ordenados do mais longo para o mais curto para evitar falsos positivos
// (ex: "sao jose do rio preto" casa SJP antes de "rio" casar GIG; "porto velho" casa PVH antes de "porto alegre")
const SORTED_AIRPORT_ALIASES: Array<{ alias: string; code: string; regex: RegExp }> = ALL_AIRPORT_LIST.flatMap(
  (ap) =>
    ap.aliases.map((alias) => ({
      alias,
      code: ap.code,
      regex: new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`),
    }))
).sort((a, b) => b.alias.length - a.alias.length);

export function isSameMetro(codeA?: string | null, codeB?: string | null): boolean {
  if (!codeA || !codeB) return false;
  const a = codeA.toUpperCase();
  const b = codeB.toUpperCase();
  if (a === b) return true;
  const groups = [
    new Set(['GRU', 'CGH', 'GRU_CGH']),
    new Set(['GIG', 'SDU']),
    new Set(['CNF', 'PLU']),
  ];
  return groups.some((g) => g.has(a) && g.has(b));
}

export function detectSimpleGreeting(rawMessage: string): {
  isGreeting: boolean;
  salutation: 'bom_dia' | 'boa_tarde' | 'boa_noite' | 'ola';
} {
  const clean = normalizePt(rawMessage)
    .replace(/[!?.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || clean.length > 48) {
    return { isGreeting: false, salutation: 'ola' };
  }
  const greetingPattern =
    /^(?:ola|oi|oie|oii|opa|e ai|eai|fala|salve|hello|hi|bom dia|boa tarde|boa noite)(?:\s+(?:viaia|via ia|ia|pessoal|amigo|amiga|tudo bem|tudo bom|td bem|td bom|como vai|como voce esta|como vc esta|beleza|blz))*$/;
  if (!greetingPattern.test(clean)) {
    return { isGreeting: false, salutation: 'ola' };
  }
  if (clean.startsWith('bom dia')) return { isGreeting: true, salutation: 'bom_dia' };
  if (clean.startsWith('boa tarde')) return { isGreeting: true, salutation: 'boa_tarde' };
  if (clean.startsWith('boa noite')) return { isGreeting: true, salutation: 'boa_noite' };
  return { isGreeting: true, salutation: 'ola' };
}

/**
 * Via rápida instantânea (< 15ms) para pedidos diretos de "3 exemplos / 3 lugares de viagem no Brasil"
 * sem filtros temáticos complexos — evita espera desnecessária de LLM e exibe as 2 fotos de cada destino na hora.
 */
export function detectThreeSuggestionsFastPath(
  rawMessage: string,
  alreadyShownCodes?: Set<string>
): {
  matched: boolean;
  assistantReply: string;
  quickReplies: string[];
} {
  const clean = normalizePt(rawMessage)
    .replace(/[!?.,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const asksThree =
    /\b(3|tres)\s+(exemplos?|lugares?|destinos?|opcoes?|viagens?|sugestoes?|cidades?)\b/.test(clean) ||
    /\b(sugira|sugerir|me de|dar|mostre|mostrar|indique|indica)\s+(3|tres)\b/.test(clean);

  if (!asksThree) {
    return { matched: false, assistantReply: '', quickReplies: [] };
  }

  // Se o usuário pediu um recorte específico (tema, orçamento, data comemorativa, cidade), deixa o LLM personalizar
  const hasCustomFilter =
    /\b(crianca|criancas|bebe|idoso|pet|cachorro|lua de mel|romantico|inverno|neve|frio|reveillon|ano novo|natal|carnaval|pascoa|junho|julho|agosto|setembro|outubro|novembro|dezembro|janeiro|fevereiro|marco|abril|maio|barato|economico|luxo|ecoturismo|trilha|cachoeira|chapada|pantanal|amazonia|nordeste|sul|sudeste|norte|centro oeste|bate e volta|fim de semana|r\$|\d{3,5})\b/.test(
      clean
    );

  if (hasCustomFilter) {
    return { matched: false, assistantReply: '', quickReplies: [] };
  }

  const firstSetAlreadyShown =
    Boolean(alreadyShownCodes?.has('MCZ')) &&
    Boolean(alreadyShownCodes?.has('POA')) &&
    Boolean(alreadyShownCodes?.has('GIG'));

  if (firstSetAlreadyShown) {
    return {
      matched: true,
      assistantReply: `Separei mais **3 destinos incríveis pelo Brasil**, com estilos bem diferentes para você escolher:\n\n**1. Florianópolis (FLN)** — Ilha com mais de 40 praias, águas cristalinas na Ilha do Campeche, ostras frescas e trilhas incríveis. Ideal para **5 dias**.\n\n**2. Salvador (SSA)** — Cultura vibrante, Pelourinho histórico, pôr do sol no Farol da Barra e gastronomia baiana única. Ideal para **4 a 5 dias**.\n\n**3. Recife & Porto de Galinhas (REC)** — Piscinas naturais de corais, Recife Antigo, Olinda e culinária pernambucana. Ideal para **5 dias**.\n\nQual dos 3 combina mais com sua próxima viagem? Toque em uma opção abaixo ou me diga sua cidade de saída para eu montar tudo:`,
      quickReplies: [
        'Escolher Florianópolis (FLN)',
        'Escolher Salvador (SSA)',
        'Escolher Recife (REC)',
      ],
    };
  }

  return {
    matched: true,
    assistantReply: `Separei **3 experiências marcantes pelo Brasil** com perfis bem diferentes para inspirar sua viagem:\n\n**1. Maceió (MCZ)** — Mar azul-turquesa estilo Caribe brasileiro, piscinas naturais de Pajuçara e excelente custo-benefício. Ideal para **5 dias**.\n\n**2. Gramado / Serra Gaúcha (POA)** — Clima acolhedor de serra, arquitetura europeia, Lago Negro, fondues e chocolates artesanais. Ideal para **4 dias**.\n\n**3. Rio de Janeiro (GIG)** — Pôr do sol no Arpoador, Cristo Redentor, Pão de Açúcar, praias icônicas e alta gastronomia. Ideal para **4 a 5 dias**.\n\nQual desses 3 destinos combina mais com você? Escolha abaixo (ou me conte de qual cidade vai sair):`,
    quickReplies: [
      'Escolher Maceió (MCZ)',
      'Escolher Gramado (POA)',
      'Escolher Rio de Janeiro (GIG)',
      'Me dê outros 3 exemplos no Brasil',
    ],
  };
}

function matchFirstAirportInChunk(chunk: string): string | null {
  const clean = chunk.trim();
  if (!clean) return null;
  if (
    (/\bsao paulo\b/.test(clean) || /\bsp\b/.test(clean)) &&
    !/\bguarulhos\b/.test(clean) &&
    !/\bcongonhas\b/.test(clean) &&
    !/\bsao jose\b/.test(clean) &&
    !/\bcampinas\b/.test(clean) &&
    !/\bribeirao\b/.test(clean)
  ) {
    return 'GRU_CGH';
  }
  for (const item of SORTED_AIRPORT_ALIASES) {
    if (item.regex.test(clean)) return item.code;
  }
  return null;
}

function matchAllAirportsInChunk(chunk: string, excludeCode?: string | null): string[] {
  let remaining = ` ${chunk.trim()} `;
  const found: string[] = [];

  for (const item of SORTED_AIRPORT_ALIASES) {
    if (item.regex.test(remaining)) {
      if (!isSameMetro(item.code, excludeCode) && !found.includes(item.code)) {
        found.push(item.code);
      }
      // Remove trecho casado para não casar sub-palavras (ex: "rio" dentro de "rio preto")
      remaining = remaining.replace(item.regex, ' ');
    }
  }
  return found;
}

/**
 * Detecta aeroportos mencionados em linguagem natural (origem vs destino)
 * cobrindo TODA a malha aérea nacional (todos os 27 estados e capitais + interior).
 * Suporta tanto "saindo de X para Y" quanto "para Y, saindo de X" sem nunca trocar origem e destino.
 */
export function detectMentionedAirports(rawOrLower: string): {
  originCode: string | null;
  destinationCodes: string[];
} {
  const lower = normalizePt(rawOrLower);
  let originCode: string | null = null;
  const destinationCodes: string[] = [];

  // 1A. Padrão direto: "saindo de X para Y" / "de X para Y"
  const forwardPairMatch = lower.match(
    /(?:saindo d[eoa]|partindo d[eoa]|saio d[eoa]|sair d[eoa]|voo d[eoa]|viajar d[eoa]|ir d[eoa]|d[eoa])\s+([a-z\s-]{2,34}?)\s*,?\s*(?:para|pra|pro|rumo a|ate)\s+([a-z\s-]{2,45}?)(?:\s*(?:,|\.|;|\b(?:de|do|da|entre|a partir|em|por|com|no|na|nos|nas|dia|dias|adulto|adultos|pessoa|pessoas|ate r|r\$|\d)\b)|$)/
  );

  if (forwardPairMatch) {
    const orig = matchFirstAirportInChunk(forwardPairMatch[1]);
    if (orig) originCode = orig;

    const dests = matchAllAirportsInChunk(forwardPairMatch[2], originCode);
    for (const d of dests) {
      if (!destinationCodes.includes(d)) destinationCodes.push(d);
    }
  }

  // 1B. Padrão invertido: "para Y, saindo de X" / "viagem para Y saindo de X"
  if (!originCode || destinationCodes.length === 0) {
    const reversePairMatch = lower.match(
      /(?:para|pra|pro|rumo a|destino|visitar|conhecer)\s+([a-z\s-]{2,42}?)\s*(?:,|\s)+\s*(?:saindo d[eoa]|partindo d[eoa]|saio d[eoa]|sair d[eoa]|origem(?:\s+em|\s+d[eoa])?)\s+([a-z\s-]{2,34}?)(?:\s*(?:,|\.|;|\b(?:em|por|com|no|na|nos|nas|dia|dias|adulto|adultos|pessoa|pessoas|ate r|r\$|\d)\b)|$)/
    );
    if (reversePairMatch) {
      const orig = matchFirstAirportInChunk(reversePairMatch[2]);
      if (orig) originCode = orig;

      const dests = matchAllAirportsInChunk(reversePairMatch[1], originCode);
      if (dests.length > 0) {
        destinationCodes.length = 0;
        for (const d of dests) {
          if (!destinationCodes.includes(d)) destinationCodes.push(d);
        }
      }
    }
  }

  // 2. Padrão explícito só de origem: "saindo de X" / "saio de X" / "origem X"
  if (!originCode) {
    const explicitOriginMatch = lower.match(
      /(?:saindo d[eoa]|partindo d[eoa]|origem(?:\s+em|\s+d[eoa])?|saio d[eoa]|sair d[eoa]|viajar d[eoa]|voo d[eoa])\s+([a-z\s-]{2,34}?)(?:\s*(?:,|\.|;|\b(?:para|pra|pro|rumo|com|em|por|de|dia|dias|pessoa|pessoas|adulto|adultos|\d)\b)|$)/
    );
    if (explicitOriginMatch) {
      originCode = matchFirstAirportInChunk(explicitOriginMatch[1]);
    }
  }

  // Verificar "Guarulhos ou Congonhas"
  if (
    /\b(guarulhos ou congonhas|gru ou cgh|cgh ou gru|qualquer um dos dois|ambos os aeroportos)\b/.test(
      lower
    ) ||
    (/\b(guarulhos|gru)\b/.test(lower) && /\b(congonhas|cgh)\b/.test(lower))
  ) {
    originCode = 'GRU_CGH';
  }

  // 3. Padrão explícito só de destino: "para X" / "ir pra X" / "destino X"
  if (destinationCodes.length === 0) {
    const explicitDestMatch = lower.match(
      /(?:para|pra|pro|rumo a|destino|visitar|conhecer)\s+([a-z\s-]{2,48}?)(?:\s*(?:,|\.|;|\b(?:em|por|saindo|partindo|saio|origem|de|do|da|ate|com|no|na|dia|dias|adulto|adultos|pessoa|pessoas|\d)\b)|$)/
    );
    if (explicitDestMatch) {
      const dests = matchAllAirportsInChunk(explicitDestMatch[1], originCode);
      for (const d of dests) {
        if (!destinationCodes.includes(d)) destinationCodes.push(d);
      }
    }
  }

  // 4. Varredura geral caso o usuário cite apenas o nome da cidade sem preposição (longest-match-first)
  if (!originCode && destinationCodes.length === 0) {
    const allFound = matchAllAirportsInChunk(lower, null);
    for (const code of allFound) {
      if (!destinationCodes.includes(code)) destinationCodes.push(code);
    }
  } else if (destinationCodes.length === 0 && originCode) {
    // Origem já achada, ver se há outra cidade citada no restante da frase
    const allFound = matchAllAirportsInChunk(lower, originCode);
    for (const code of allFound) {
      if (!destinationCodes.includes(code)) destinationCodes.push(code);
    }
  }

  // Garantia absoluta: destino NUNCA pode ser a mesma cidade/região metropolitana da origem
  const safeDests = destinationCodes.filter((d) => !isSameMetro(d, originCode));
  return { originCode, destinationCodes: safeDests };
}

export function processUserMessage(
  rawMessage: string,
  currentCriteria: TravelCriteria,
  lastQuestionTopic: string | null = null
): AgentTurnResponse {
  const text = rawMessage.trim();
  const lower = normalizePt(text);

  const next: TravelCriteria = {
    ...currentCriteria,
    travelClass: 'economy',
    tripType: 'roundtrip',
    preferredAirlines: [...(currentCriteria.preferredAirlines || [])],
  };

  const newlyExtracted: string[] = [];
  const scopeWarnings: string[] = [];

  // TRAVA ABSOLUTA DE ESCOPO: somente voos domésticos no Brasil (sem rotas internacionais)
  const intlCheck = detectInternationalTravelIntent(text);
  if (intlCheck.isInternational) {
    scopeWarnings.push(BRAZIL_ONLY_WARNING);
    return {
      updatedCriteria: currentCriteria,
      newlyExtracted: [],
      scopeWarnings,
      assistantReply: `No momento, a **ViaIA funciona exclusivamente para viagens e voos dentro do Brasil** — ainda não temos rotas de busca para voos internacionais${
        intlCheck.matchedPlace && intlCheck.matchedPlace !== 'destino internacional'
          ? ` (${intlCheck.matchedPlace})`
          : ''
      }.\n\nSe quiser, posso planejar uma viagem incrível por **qualquer uma das 74 cidades brasileiras** com voos reais, hotéis, mapa, restaurantes e clima:\n• **Clima europeu e serra:** Gramado / Serra Gaúcha (POA) ou Curitiba (CWB)\n• **Mar azul-turquesa estilo Caribe:** Maceió (MCZ) ou Recife / Porto de Galinhas (REC)\n• **Cidade vibrante e praias icônicas:** Rio de Janeiro (GIG) ou Florianópolis (FLN)\n\nQual destino dentro do Brasil você gostaria de explorar?`,
      quickReplies: [],
      isReadyForSummary: false,
    };
  }

  if (/\b(milha|milhas|pontos|smiles|latam pass|tudoazul)\b/.test(lower)) {
    scopeWarnings.push(
      'As consultas em tempo real monitoram tarifas em reais (R$); emissões com milhas não são cotadas automaticamente.'
    );
  }
  if (/\b(voepass|passaredo)\b/.test(lower)) {
    scopeWarnings.push(
      'Atenção regulatória: a VOEPASS (2Z) teve o COA cassado pela ANAC em 2025 e não opera voos regulares. Buscaremos em LATAM, GOL, Azul, Azul Conecta e Abaeté.'
    );
  }

  // 1. Extrair e-mail
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    next.email = emailMatch[0].toLowerCase();
    newlyExtracted.push(`E-mail: ${next.email}`);
  }

  // 2. Preferência de voos diretos vs conexões
  if (/\b(com escala|com conexao|aceito escala|aceito conexao|qualquer voo|tanto faz escala)\b/.test(lower)) {
    next.directFlightsOnly = false;
    newlyExtracted.push('Voos: Aceita diretos e com conexão');
  } else if (/\b(apenas direto|so direto|somente direto|voo direto|voos diretos|sem escala|sem conexao)\b/.test(lower)) {
    next.directFlightsOnly = true;
    newlyExtracted.push('Voos: Apenas diretos');
  }

  // 3. Companhias aéreas brasileiras preferidas
  const detectedAirlines: AirlineCode[] = [];
  if (/\b(latam|tam)\b/.test(lower)) detectedAirlines.push('LA');
  if (/\b(gol|voegol)\b/.test(lower)) detectedAirlines.push('G3');
  if (/\b(azul conecta)\b/.test(lower)) detectedAirlines.push('2F');
  else if (/\b(azul|voeazul)\b/.test(lower)) detectedAirlines.push('AD');
  if (/\b(abaete)\b/.test(lower)) detectedAirlines.push('E4');

  if (/\b(todas as companhias|todas as cias|qualquer companhia)\b/.test(lower)) {
    next.preferredAirlines = [];
    newlyExtracted.push('Companhias: Todas do Brasil');
  } else if (detectedAirlines.length > 0) {
    next.preferredAirlines = detectedAirlines;
    newlyExtracted.push(
      `Companhias: ${detectedAirlines.map((c) => BRAZILIAN_AIRLINES[c].shortName).join(', ')}`
    );
  }

  // 4. Datas exatas (DD/MM, DD/MM/YYYY, "10 de dezembro a 15 de dezembro") e Mês
  const monthMap: Array<{ key: string; label: string; num: number }> = [
    { key: 'janeiro', label: 'Janeiro', num: 1 },
    { key: 'fevereiro', label: 'Fevereiro', num: 2 },
    { key: 'marco', label: 'Março', num: 3 },
    { key: 'abril', label: 'Abril', num: 4 },
    { key: 'maio', label: 'Maio', num: 5 },
    { key: 'junho', label: 'Junho', num: 6 },
    { key: 'julho', label: 'Julho', num: 7 },
    { key: 'agosto', label: 'Agosto', num: 8 },
    { key: 'setembro', label: 'Setembro', num: 9 },
    { key: 'outubro', label: 'Outubro', num: 10 },
    { key: 'novembro', label: 'Novembro', num: 11 },
    { key: 'dezembro', label: 'Dezembro', num: 12 },
  ];

  const resolveIsoForDayMonth = (day: number, month: number, explicitYear?: number): string | null => {
    if (day < 1 || day > 31 || month < 1 || month > 12) return null;
    const now = new Date();
    let year = explicitYear || now.getFullYear();
    if (year < 100) year += 2000;
    const candidate = new Date(year, month - 1, day, 12, 0, 0);
    if (!explicitYear) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (candidate.getTime() < today.getTime()) {
        year += 1;
      }
    }
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };

  // Padrão DD/MM(/YYYY) — aceita 1 ou 2 datas na mesma mensagem (ida e volta)
  const slashDates = Array.from(lower.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g));
  if (slashDates.length > 0) {
    const depIso = resolveIsoForDayMonth(
      Number(slashDates[0][1]),
      Number(slashDates[0][2]),
      slashDates[0][3] ? Number(slashDates[0][3]) : undefined
    );
    if (depIso) {
      next.departureDateIso = depIso;
      next.flexibility = 'exact_range';
      if (slashDates.length >= 2) {
        const retIso = resolveIsoForDayMonth(
          Number(slashDates[1][1]),
          Number(slashDates[1][2]),
          slashDates[1][3] ? Number(slashDates[1][3]) : undefined
        );
        if (retIso && retIso > depIso) {
          next.returnDateIso = retIso;
          const diff = Math.round(
            (new Date(`${retIso}T12:00:00`).getTime() - new Date(`${depIso}T12:00:00`).getTime()) /
              (24 * 3600 * 1000)
          );
          if (diff >= 1 && diff <= 30) {
            next.minDays = diff;
            next.maxDays = diff;
          }
          next.period = `${slashDates[0][1]}/${slashDates[0][2]} a ${slashDates[1][1]}/${slashDates[1][2]}`;
          newlyExtracted.push(`Datas exatas: ${next.period}`);
        }
      } else {
        next.period = `Saída em ${slashDates[0][1]}/${slashDates[0][2]}`;
        newlyExtracted.push(`Data de ida: ${slashDates[0][1]}/${slashDates[0][2]}`);
      }
    }
  } else {
    // Padrão "10 de dezembro a 15 de dezembro" ou "dia 10 de dezembro"
    const writtenDates = Array.from(
      lower.matchAll(
        /\b(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/g
      )
    );
    if (writtenDates.length > 0) {
      const m1 = monthMap.find((m) => m.key === writtenDates[0][2]);
      const depIso = m1 ? resolveIsoForDayMonth(Number(writtenDates[0][1]), m1.num) : null;
      if (depIso) {
        next.departureDateIso = depIso;
        next.flexibility = 'exact_range';
        if (writtenDates.length >= 2) {
          const m2 = monthMap.find((m) => m.key === writtenDates[1][2]);
          const retIso = m2 ? resolveIsoForDayMonth(Number(writtenDates[1][1]), m2.num) : null;
          if (retIso && retIso > depIso) {
            next.returnDateIso = retIso;
            const diff = Math.round(
              (new Date(`${retIso}T12:00:00`).getTime() - new Date(`${depIso}T12:00:00`).getTime()) /
                (24 * 3600 * 1000)
            );
            if (diff >= 1 && diff <= 30) {
              next.minDays = diff;
              next.maxDays = diff;
            }
            next.period = `${writtenDates[0][1]} de ${m1?.label} a ${writtenDates[1][1]} de ${m2?.label}`;
            newlyExtracted.push(`Datas exatas: ${next.period}`);
          }
        } else {
          next.period = `${writtenDates[0][1]} de ${m1?.label}`;
          newlyExtracted.push(`Data de ida: ${next.period}`);
        }
      }
    }
  }

  for (const m of monthMap) {
    if (!next.departureDateIso && new RegExp(`\\b${m.key}\\b`).test(lower)) {
      if (next.period !== m.label) {
        next.period = m.label;
        next.flexibility = next.flexibility || 'flexible_month';
        newlyExtracted.push(`Período: ${m.label}`);
      }
      break;
    }
  }

  if (
    !next.period &&
    /\b(proximos 90 dias|90 dias|qualquer mes|qualquer data|datas flexiveis|proximo mes|esse mes|este mes)\b/.test(
      lower
    )
  ) {
    next.period = 'Próximos 90 dias (datas flexíveis)';
    next.flexibility = 'any_90_days';
    newlyExtracted.push('Período: Próximos 90 dias');
  }

  // 5. Origem e Destinos em TODO O BRASIL (todos os 27 estados)
  const { originCode, destinationCodes } = detectMentionedAirports(lower);

  if (lastQuestionTopic === 'origin' && destinationCodes.length > 0 && !originCode) {
    next.origin = destinationCodes[0];
    const ap = BRAZILIAN_AIRPORTS[destinationCodes[0]];
    newlyExtracted.push(`Origem: ${ap.city} (${ap.code})`);
  } else {
    if (originCode && originCode !== next.origin) {
      next.origin = originCode;
      const originLabel =
        originCode === 'GRU_CGH'
          ? 'São Paulo (GRU ou CGH)'
          : `${BRAZILIAN_AIRPORTS[originCode]?.city} (${originCode})`;
      newlyExtracted.push(`Origem: ${originLabel}`);
    } else if (
      lastQuestionTopic === 'origin' &&
      /\b(ambos|qualquer|tanto faz|os dois|qualquer um)\b/.test(lower)
    ) {
      next.origin = 'GRU_CGH';
      newlyExtracted.push('Origem: São Paulo (GRU ou CGH)');
    }

    if (destinationCodes.length > 0) {
      next.destinations = destinationCodes;
      const names = destinationCodes
        .map((c) => `${BRAZILIAN_AIRPORTS[c]?.city} (${c})`)
        .join(', ');
      newlyExtracted.push(`Destinos: ${names}`);
    } else if (/\b(nordeste|praias do nordeste)\b/.test(lower)) {
      next.destinations = ['MCZ', 'REC', 'SSA'];
      newlyExtracted.push('Destinos: Nordeste (MCZ, REC, SSA)');
    } else if (/\b(sul do brasil|regiao sul)\b/.test(lower)) {
      next.destinations = ['FLN', 'POA', 'CWB'];
      newlyExtracted.push('Destinos: Região Sul (FLN, POA, CWB)');
    } else if (
      /\b(qualquer destino|me surpreenda|tanto faz o destino|todo o brasil)\b/.test(lower)
    ) {
      next.destinations = 'ALL';
      newlyExtracted.push('Destinos: Destaques pelo Brasil');
    }
  }

  // 6. Orçamento por pessoa
  const currencyRegex =
    /(?:r\$\s*|ate\s+r\$\s*|ate\s+|gastar\s+ate\s+|orcamento\s+de\s*)(\d{1,2}\.?\d{3}|\d{3,4})\b/i;
  const budgetMatch = lower.match(currencyRegex);
  if (budgetMatch) {
    const rawValue = Number(budgetMatch[1].replace(/\./g, ''));
    if (rawValue >= 250 && rawValue <= 25000) {
      next.maxBudgetPerPerson = rawValue;
      newlyExtracted.push(`Orçamento: até R$ ${rawValue.toLocaleString('pt-BR')}/pessoa`);
    }
  } else if (
    /\b(referencia|usar referencia|sem orcamento fixo|mais barata|bom preco)\b/.test(lower)
  ) {
    if (next.maxBudgetPerPerson === null) {
      next.maxBudgetPerPerson = 'REFERENCE';
      newlyExtracted.push('Orçamento: Referência de mercado');
    }
  }

  // 7. Duração da viagem (2 a 21 dias)
  const rangeDaysMatch = lower.match(/(?:de|entre)?\s*(\d{1,2})\s*(?:a|ate|e|-)\s*(\d{1,2})\s*dias\b/);
  const singleDaysMatch = lower.match(/\b(\d{1,2})\s*dias\b/);

  if (rangeDaysMatch) {
    const d1 = Math.max(2, Number(rangeDaysMatch[1]));
    const d2 = Math.min(21, Number(rangeDaysMatch[2]));
    if (d1 <= d2) {
      next.minDays = d1;
      next.maxDays = d2;
      newlyExtracted.push(`Duração: ${d1} a ${d2} dias`);
    }
  } else if (/\b(uma semana|1 semana|sete dias)\b/.test(lower)) {
    next.minDays = 5;
    next.maxDays = 7;
    newlyExtracted.push('Duração: 5 a 7 dias');
  } else if (/\b(duas semanas|2 semanas|15 dias)\b/.test(lower)) {
    next.minDays = 12;
    next.maxDays = 15;
    newlyExtracted.push('Duração: 12 a 15 dias');
  } else if (/\b(ano novo|reveillon|virada do ano|virada)\b/.test(lower)) {
    const nowYear = new Date().getFullYear();
    next.period = 'Réveillon (29/12 a 03/01)';
    next.departureDateIso = `${nowYear}-12-29`;
    next.returnDateIso = `${nowYear + 1}-01-03`;
    next.flexibility = 'exact_range';
    if (!next.minDays) next.minDays = 5;
    if (!next.maxDays) next.maxDays = 5;
    newlyExtracted.push('Período: Réveillon (29/12 a 03/01)');
  } else if (/\b(natal)\b/.test(lower)) {
    const nowYear = new Date().getFullYear();
    next.period = 'Natal (23/12 a 27/12)';
    next.departureDateIso = `${nowYear}-12-23`;
    next.returnDateIso = `${nowYear}-12-27`;
    next.flexibility = 'exact_range';
    if (!next.minDays) next.minDays = 4;
    if (!next.maxDays) next.maxDays = 4;
    newlyExtracted.push('Período: Natal (23/12 a 27/12)');
  } else if (/\b(carnaval)\b/.test(lower)) {
    const targetYear = new Date().getMonth() > 2 ? new Date().getFullYear() + 1 : new Date().getFullYear();
    next.period = `Carnaval (${targetYear})`;
    next.departureDateIso = `${targetYear}-02-05`;
    next.returnDateIso = `${targetYear}-02-10`;
    next.flexibility = 'exact_range';
    if (!next.minDays) next.minDays = 5;
    if (!next.maxDays) next.maxDays = 5;
    newlyExtracted.push(`Período: Carnaval (${targetYear})`);
  } else if (/\b(fim de semana|final de semana|feriado)\b/.test(lower)) {
    next.minDays = 3;
    next.maxDays = 4;
    next.flexibility = 'weekends';
    newlyExtracted.push('Duração: 3 a 4 dias');
  } else if (singleDaysMatch) {
    const d = Math.min(21, Math.max(2, Number(singleDaysMatch[1])));
    next.minDays = d;
    next.maxDays = d;
    newlyExtracted.push(`Duração: ${d} dias`);
  }

  // 8. Passageiros (1 a 6 adultos)
  const paxNumMatch = lower.match(/\b([1-6])\s*(?:pessoas|adultos|passageiros)\b/);
  if (paxNumMatch) {
    next.passengers = Number(paxNumMatch[1]);
    newlyExtracted.push(
      `Passageiros: ${next.passengers} ${next.passengers === 1 ? 'adulto' : 'adultos'}`
    );
  } else if (/\b(duas pessoas|dois adultos|casal|eu e minha|eu e meu|para dois|para 2)\b/.test(lower)) {
    next.passengers = 2;
    newlyExtracted.push('Passageiros: 2 adultos');
  } else if (/\b(uma pessoa|um adulto|sozinho|sozinha|individual|para mim)\b/.test(lower)) {
    next.passengers = 1;
    newlyExtracted.push('Passageiros: 1 adulto');
  } else if (/\b(tres pessoas|tres adultos)\b/.test(lower)) {
    next.passengers = 3;
    newlyExtracted.push('Passageiros: 3 adultos');
  } else if (/\b(quatro pessoas|quatro adultos|familia)\b/.test(lower)) {
    next.passengers = 4;
    newlyExtracted.push('Passageiros: 4 adultos');
  } else if (lastQuestionTopic === 'passengers') {
    const soloDigit = lower.match(/\b([1-6])\b/);
    if (soloDigit) {
      next.passengers = Number(soloDigit[1]);
      newlyExtracted.push(
        `Passageiros: ${next.passengers} ${next.passengers === 1 ? 'adulto' : 'adultos'}`
      );
    }
  }

  // Verificar completude dos 4 pilares (origem + destino + dias + pessoas)
  const ready = isCriteriaCompleteForSummary(next);
  const originText =
    next.origin === 'GRU_CGH'
      ? 'São Paulo (GRU/CGH)'
      : next.origin
      ? `${BRAZILIAN_AIRPORTS[next.origin]?.city || next.origin} (${next.origin})`
      : null;

  const destText =
    next.destinations === 'ALL'
      ? 'os principais destinos do Brasil'
      : Array.isArray(next.destinations) && next.destinations.length > 0
      ? next.destinations.map((d) => `${BRAZILIAN_AIRPORTS[d]?.city || d} (${d})`).join(', ')
      : null;

  if (ready) {
    const daysText =
      next.minDays === next.maxDays ? `${next.minDays} dias` : `${next.minDays} a ${next.maxDays} dias`;
    return {
      updatedCriteria: next,
      newlyExtracted,
      scopeWarnings,
      assistantReply: `Perfeito! Já montei o planejamento completo de **${originText}** para **${destText}** (${daysText}, **${next.passengers} ${
        next.passengers === 1 ? 'adulto' : 'adultos'
      }**${next.period ? ` em **${next.period}**` : ''}). Confira logo abaixo o **mapa interativo**, os **voos**, o **mapa de assentos com valores**, **Voo + Hotel**, **restaurantes, bares, lojas, passeios**, **clima ao vivo** e a **estimativa completa de gastos** — e pode continuar me pedindo ajustes à vontade!`,
      quickReplies: [],
      isReadyForSummary: true,
    };
  }

  // Resposta natural e dinâmica perguntando apenas o que falta (ZERO perguntas pré-prontas!)
  const missingParts: string[] = [];
  if (!destText) missingParts.push('para qual cidade do Brasil você quer viajar');
  if (!originText) missingParts.push('de qual cidade/aeroporto pretende sair');
  if (!next.minDays || !next.maxDays) missingParts.push('quantos dias pretende ficar');
  if (!next.passengers) missingParts.push('quantas pessoas vão viajar');

  let assistantReply = '';
  if (originText && destText) {
    assistantReply = `Ótima escolha de rota: **${originText} → ${destText}**! Já tracei o mapa logo abaixo. Para eu montar os voos, hotéis, assentos, roteiro com restaurantes/bares e o valor estimado da viagem, me conta: **${missingParts.join(' e ')}**${
      !next.period ? ' (e em qual mês ou época você prefere ir)?' : '?'
    }`;
  } else if (destText) {
    assistantReply = `Adorei a ideia de ir para **${destText}**! Para eu montar todo o planejamento completo para você, me diga: **${missingParts.join(', ')}**${
      !next.period ? ' e em qual mês pretende viajar?' : '?'
    }`;
  } else if (originText) {
    assistantReply = `Anotado que você sai de **${originText}**! Me conta **${missingParts.join(', ')}** para eu montar sua viagem sob medida pelo Brasil.`;
  } else if (/\b(ano novo|reveillon|virada)\b/.test(lower)) {
    assistantReply = `Que demais planejar o **Ano Novo**! Já deixei pré-selecionada a janela clássica de **29/12 a 03/01 (5 dias)**. Aqui vão **3 pacotes imperdíveis no Brasil** (cada um com uma vibe diferente):

• **Rio de Janeiro (GIG)** — O Réveillon mais icônico do mundo em Copacabana e Ipanema, com fogos, praia e rooftops incríveis.
• **Maceió (MCZ)** — Águas azul-turquesa, piscinas naturais de Pajuçara, beach clubs animados na Ponta Verde e clima quente garantido.
• **Florianópolis (FLN)** — Combina praias paradisíacas (Jurerê, Campeche, Lagoa da Conceição), trilhas e festas de virada de alto nível.

Qual desses estilos combina mais com você (ou prefere **Gramado/Serra Gaúcha (POA)** ou **Salvador (SSA)**)? Me diga **de qual cidade você vai sair** e **quantas pessoas vão**, que eu já trago os voos, hotéis e valores ao vivo!`;
  } else if (/\b(natal|frio|serra|inverno|romantico|lua de mel|casal)\b/.test(lower)) {
    assistantReply = `Tenho **3 sugestões perfeitas** para esse clima especial pelo Brasil:

• **Gramado / Serra Gaúcha (POA)** — Arquitetura europeia, fondue, vinícolas no Vale dos Vinhedos e o famoso Natal Luz.
• **Florianópolis (FLN)** — Pousadas charmosas frente ao mar, mirantes, gastronomia de ostras e praias tranquilas.
• **Rio de Janeiro (GIG)** — Pôr do sol no Arpoador, passeio de barco na Baía de Guanabara e restaurantes autorais em Santa Teresa e Ipanema.

Qual deles te encantou mais — e de qual cidade vocês pretendem sair?`;
  } else if (/\b(carnaval|festa|praia|sol|calor|nordeste)\b/.test(lower)) {
    assistantReply = `Para sol, praia e energia lá em cima, aqui vão **3 pacotes campeões no Brasil**:

• **Salvador (SSA)** — Cultura única, Farol da Barra, Pelourinho, praia e a maior festa de rua do planeta.
• **Maceió (MCZ)** — Mar cristalino de piscina natural, Praia do Gunga e São Miguel dos Milagres com excelente custo-benefício.
• **Recife & Porto de Galinhas (REC)** — Combina Recife Antigo/Olinda com as águas mornas de Porto de Galinhas e Carneiros.

De qual cidade você sai e qual desses destinos quer cotar em tempo real agora?`;
  } else if (/\b(natureza|ecoturismo|cachoeira|aventura|amazonia|floresta)\b/.test(lower)) {
    assistantReply = `Para uma imersão inesquecível na natureza brasileira, vale olhar estas **3 opções**:

• **Foz do Iguaçu (IGU)** — Cataratas do Iguaçu, Parque das Aves e passeio de barco Macuco Safari.
• **Manaus (MAO)** — Encontro das Águas, Teatro Amazonas, hotéis de selva e gastronomia amazônica.
• **Florianópolis (FLN)** — Trilhas costeiras (Lagoinha do Leste), lagoas e mais de 40 praias.

Qual deles combina mais com o seu perfil — e de qual aeroporto você embarca?`;
  } else if (/\b(sugerir|sugira|sugestao|indica|indique|pacote|viagem|onde ir|ideia|recomend)\b/.test(lower)) {
    assistantReply = `Com prazer! Aqui vão **3 sugestões completas de viagem pelo Brasil** para inspirar seu próximo pacote:

• **Maceió (MCZ)** — Praias caribenhas brasileiras, piscinas naturais e ótima relação custo-benefício em hotéis à beira-mar.
• **Rio de Janeiro (GIG)** — Roteiro clássico entre Cristo Redentor, Pão de Açúcar, Ipanema e gastronomia carioca.
• **Florianópolis (FLN)** — Natureza, praias incríveis, bares à beira da lagoa e excelente estrutura para casal, amigos ou família.

Prefere **praia**, **serra/frio**, **natureza** ou **cidade grande**? Me conte de qual cidade você sai e quantos dias tem livres que eu já trago voos e hotéis ao vivo!`;
  } else {
    assistantReply =
      'Adorei conversar com você! Posso sugerir destinos por estilo (praia, serra, Réveillon, ecoturismo ou econômico) ou montar seu pacote completo na hora — me diga o que você está buscando ou qual cidade do Brasil tem vontade de conhecer!';
  }

  return {
    updatedCriteria: next,
    newlyExtracted,
    scopeWarnings,
    assistantReply,
    quickReplies: [],
    isReadyForSummary: false,
  };
}

export function detectNextQuestionTopic(criteria: TravelCriteria): string | null {
  if (!criteria.destinations) return 'destinations';
  if (!criteria.origin) return 'origin';
  if (!criteria.passengers) return 'passengers';
  if (!criteria.minDays || !criteria.maxDays) return 'duration';
  if (!criteria.period) return 'period';
  if (criteria.maxBudgetPerPerson === null) return 'budget';
  return null;
}
