import { BRAZILIAN_AIRPORTS } from './brazilAviation.ts';
import { isSameMetro } from '../services/aiAgent.ts';
import type { TravelCriteria } from '../types/viaia.ts';

export interface DestinationVisualPhoto {
  url: string;
  caption: string;
}

export interface DestinationVisual {
  code: string;
  city: string;
  state: string;
  image: string;
  photos: DestinationVisualPhoto[];
  subtitle: string;
  bestSeason: string;
}

const PHOTOS_BY_CODE: Record<string, DestinationVisualPhoto[]> = {
  MCZ: [
    {
      url: '/destinations/maceio.jpg',
      caption: 'Piscinas naturais de Pajuçara e jangadas no mar azul-turquesa',
    },
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Orla de Ponta Verde com coqueiros e águas cristalinas',
    },
  ],
  NAT: [
    {
      url: '/destinations/maceio.jpg',
      caption: 'Litoral potiguar com mar cristalino e jangadas',
    },
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Praias tropicais e coqueirais do Nordeste',
    },
  ],
  FOR: [
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Praias ensolaradas e orla com coqueiros no Ceará',
    },
    {
      url: '/destinations/maceio.jpg',
      caption: 'Águas mornas e passeios de jangada pelo litoral',
    },
  ],
  JPA: [
    {
      url: '/destinations/maceio.jpg',
      caption: 'Piscinas naturais e mar calmo da Paraíba',
    },
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Orla arborizada com águas azul-turquesa',
    },
  ],
  AJU: [
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Orla tropical e praias extensas em Sergipe',
    },
    {
      url: '/destinations/maceio.jpg',
      caption: 'Mar calmo e sol o ano inteiro',
    },
  ],
  SLZ: [
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Litoral maranhense e porta de entrada dos Lençóis',
    },
    {
      url: '/destinations/recife-2.jpg',
      caption: 'Centro histórico colorido com azulejos coloniais',
    },
  ],
  JJD: [
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Lagoas cristalinas e redes na água em Jericoacoara',
    },
    {
      url: '/destinations/maceio.jpg',
      caption: 'Pôr do sol e águas turquesas no Ceará',
    },
  ],
  REC: [
    {
      url: '/destinations/recife.jpg',
      caption: 'Piscinas naturais de Porto de Galinhas e recifes de corais',
    },
    {
      url: '/destinations/recife-2.jpg',
      caption: 'Recife Antigo, Marco Zero e casarios históricos à beira-mar',
    },
  ],
  FEN: [
    {
      url: '/destinations/recife.jpg',
      caption: 'Águas cristalinas e recifes naturais em Pernambuco',
    },
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Praias paradisíacas de mar azul-turquesa',
    },
  ],
  SSA: [
    {
      url: '/destinations/salvador.jpg',
      caption: 'Farol da Barra e pôr do sol na Baía de Todos-os-Santos',
    },
    {
      url: '/destinations/salvador-2.jpg',
      caption: 'Pelourinho histórico e arquitetura colonial baiana',
    },
  ],
  BPS: [
    {
      url: '/destinations/salvador.jpg',
      caption: 'Litoral baiano com falésias e entardecer dourado',
    },
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Praias de águas mornas e coqueirais em Porto Seguro',
    },
  ],
  IOS: [
    {
      url: '/destinations/salvador.jpg',
      caption: 'Costa do Cacau e praias preservadas na Bahia',
    },
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Coqueirais à beira-mar no sul baiano',
    },
  ],
  GIG: [
    {
      url: '/destinations/rio.jpg',
      caption: 'Cristo Redentor e Baía de Guanabara ao pôr do sol',
    },
    {
      url: '/destinations/rio-2.jpg',
      caption: 'Praia de Ipanema e Morro Dois Irmãos na hora dourada',
    },
  ],
  SDU: [
    {
      url: '/destinations/rio.jpg',
      caption: 'Vista panorâmica do Rio de Janeiro e Pão de Açúcar',
    },
    {
      url: '/destinations/rio-2.jpg',
      caption: 'Orla de Ipanema e Morro Dois Irmãos ao entardecer',
    },
  ],
  CFB: [
    {
      url: '/destinations/rio-2.jpg',
      caption: 'Região dos Lagos e praias cristalinas do Rio',
    },
    {
      url: '/destinations/maceio-2.jpg',
      caption: 'Águas turquesas de Arraial do Cabo e Búzios',
    },
  ],
  FLN: [
    {
      url: '/destinations/florianopolis.jpg',
      caption: 'Lagoa da Conceição e mirantes da Ilha da Magia',
    },
    {
      url: '/destinations/florianopolis-2.jpg',
      caption: 'Praia e Ilha do Campeche com mar verde-esmeralda',
    },
  ],
  NVT: [
    {
      url: '/destinations/florianopolis-2.jpg',
      caption: 'Litoral catarinense de águas claras e morros verdes',
    },
    {
      url: '/destinations/florianopolis.jpg',
      caption: 'Praias e mirantes de Santa Catarina',
    },
  ],
  POA: [
    {
      url: '/destinations/gramado.jpg',
      caption: 'Centro de Gramado com arquitetura europeia e hortênsias',
    },
    {
      url: '/destinations/gramado-2.jpg',
      caption: 'Lago Negro com pedalinhos e araucárias na Serra Gaúcha',
    },
  ],
  CXJ: [
    {
      url: '/destinations/gramado.jpg',
      caption: 'Serra Gaúcha, Gramado e Canela com charme europeu',
    },
    {
      url: '/destinations/gramado-2.jpg',
      caption: 'Lago Negro e araucárias da Serra Gaúcha',
    },
  ],
};

const SEASON_BY_REGION: Record<string, string> = {
  Nordeste: 'Sol o ano todo · Set a Mar',
  Sudeste: 'Clima agradável · Abr a Nov',
  Sul: 'Praias no verão · Serra no inverno',
  Norte: 'Ecoturismo · Jun a Nov',
  'Centro-Oeste': 'Céu limpo · Mai a Set',
};

export function getDestinationVisual(code: string): DestinationVisual | null {
  const ap = BRAZILIAN_AIRPORTS[code];
  const photos = PHOTOS_BY_CODE[code];
  if (!ap || !photos || photos.length === 0) return null;
  return {
    code: ap.code,
    city: ap.city,
    state: ap.state,
    image: photos[0].url,
    photos,
    subtitle: ap.popularTagline,
    bestSeason: SEASON_BY_REGION[ap.region] || 'Ideal o ano todo',
  };
}

/**
 * Detecta os destinos corretos para exibição visual (2 imagens reais por local).
 * Regra estrita: NUNCA exibe a cidade de origem do viajante como destino e respeita
 * primeiro o destino explícito pedido pelo usuário antes de varrer menções soltas.
 */
export function detectVisualDestinations(
  assistantReply: string,
  criteria: TravelCriteria,
  alreadyShownCodes: Set<string> = new Set()
): DestinationVisual[] {
  const normalized = assistantReply
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const originCode = criteria.origin;
  const foundCodes: string[] = [];

  // 1. Verificar menções explícitas na resposta da IA (ex: quando sugere 3 exemplos de viagem)
  const priorityOrder = [
    'MCZ',
    'GIG',
    'POA',
    'FLN',
    'REC',
    'SSA',
    'NAT',
    'FOR',
    'BPS',
    'FEN',
    'SLZ',
    'JPA',
    'AJU',
    'JJD',
    'NVT',
    'CXJ',
  ];

  const mentionedInReply: string[] = [];
  for (const code of priorityOrder) {
    if (isSameMetro(code, originCode)) continue;
    const ap = BRAZILIAN_AIRPORTS[code];
    if (!ap) continue;
    const cityNorm = ap.city
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const extraAlias = code === 'POA' && /\bgramado\b/.test(normalized);
    if (
      extraAlias ||
      new RegExp(`\\b${cityNorm}\\b`).test(normalized) ||
      new RegExp(`\\(${code.toLowerCase()}\\)`).test(normalized)
    ) {
      if (!mentionedInReply.includes(code)) mentionedInReply.push(code);
    }
  }

  // Se o usuário pediu um destino específico (ex.: Maceió) e a IA não está listando 3 sugestões diferentes,
  // priorizamos exclusivamente o destino do planejamento para manter foco total sem confusão visual.
  const explicitDests = Array.isArray(criteria.destinations)
    ? criteria.destinations.filter((c) => !isSameMetro(c, originCode))
    : [];

  if (mentionedInReply.length >= 2) {
    // Caso de "3 exemplos de viagem" ou comparação de múltiplos locais
    for (const c of mentionedInReply) {
      if (!foundCodes.includes(c)) foundCodes.push(c);
    }
  } else if (explicitDests.length > 0) {
    for (const c of explicitDests) {
      if (!foundCodes.includes(c)) foundCodes.push(c);
    }
  } else if (mentionedInReply.length > 0) {
    for (const c of mentionedInReply) {
      if (!foundCodes.includes(c)) foundCodes.push(c);
    }
  } else if (criteria.destinations === 'ALL') {
    foundCodes.push('MCZ', 'GIG', 'POA');
  }

  // Garantir até 3 destinos distintos (sem repetir o mesmo destino já mostrado na conversa,
  // exceto quando a IA apresentou explicitamente 2+ exemplos novos de viagem)
  const visuals: DestinationVisual[] = [];
  const usedPrimaryImages = new Set<string>();
  const isMultiSuggestion = mentionedInReply.length >= 2;

  for (const code of foundCodes) {
    if (!isMultiSuggestion && alreadyShownCodes.has(code)) continue;
    const vis = getDestinationVisual(code);
    if (!vis) continue;
    if (usedPrimaryImages.has(vis.image)) continue;
    usedPrimaryImages.add(vis.image);
    visuals.push(vis);
    if (visuals.length >= 3) break;
  }

  return visuals;
}
