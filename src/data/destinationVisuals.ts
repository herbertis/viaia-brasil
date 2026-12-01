import { BRAZILIAN_AIRPORTS } from './brazilAviation.ts';
import type { TravelCriteria } from '../types/viaia.ts';

export interface DestinationVisual {
  code: string;
  city: string;
  state: string;
  image: string;
  subtitle: string;
  bestSeason: string;
}

const IMAGE_BY_CODE: Record<string, string> = {
  MCZ: '/destinations/maceio.jpg',
  NAT: '/destinations/maceio.jpg',
  FOR: '/destinations/maceio.jpg',
  JPA: '/destinations/maceio.jpg',
  AJU: '/destinations/maceio.jpg',
  SLZ: '/destinations/maceio.jpg',
  JJD: '/destinations/maceio.jpg',
  FEN: '/destinations/recife.jpg',
  REC: '/destinations/recife.jpg',
  SSA: '/destinations/salvador.jpg',
  BPS: '/destinations/salvador.jpg',
  IOS: '/destinations/salvador.jpg',
  GIG: '/destinations/rio.jpg',
  SDU: '/destinations/rio.jpg',
  CFB: '/destinations/rio.jpg',
  FLN: '/destinations/florianopolis.jpg',
  NVT: '/destinations/florianopolis.jpg',
  POA: '/destinations/gramado.jpg',
  CXJ: '/destinations/gramado.jpg',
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
  const img = IMAGE_BY_CODE[code];
  if (!ap || !img) return null;
  return {
    code: ap.code,
    city: ap.city,
    state: ap.state,
    image: img,
    subtitle: ap.popularTagline,
    bestSeason: SEASON_BY_REGION[ap.region] || 'Ideal o ano todo',
  };
}

/**
 * Detecta destinos inéditos mencionados na resposta da IA ou nos critérios,
 * garantindo que NUNCA repita a mesma imagem já exibida anteriormente na conversa.
 */
export function detectVisualDestinations(
  assistantReply: string,
  criteria: TravelCriteria,
  alreadyShownImages: Set<string> = new Set()
): DestinationVisual[] {
  const normalized = assistantReply
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const foundCodes: string[] = [];

  // 1. Verificar menções diretas na resposta da IA
  const priorityOrder = [
    'MCZ',
    'REC',
    'SSA',
    'GIG',
    'FLN',
    'POA',
    'NAT',
    'FOR',
    'BPS',
    'FEN',
    'IGU',
    'SLZ',
    'MAO',
    'BEL',
    'JPA',
  ];

  const originCode = criteria.origin;

  for (const code of priorityOrder) {
    if (code === originCode) continue;
    const ap = BRAZILIAN_AIRPORTS[code];
    if (!ap) continue;
    const cityNorm = ap.city
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (
      normalized.includes(cityNorm) ||
      new RegExp(`\\(${code.toLowerCase()}\\)`).test(normalized)
    ) {
      if (!foundCodes.includes(code)) foundCodes.push(code);
    }
  }

  // 2. Complementar com os destinos dos critérios se nada foi citado explicitamente
  if (foundCodes.length === 0) {
    if (criteria.destinations === 'ALL') {
      foundCodes.push('GIG', 'FLN', 'MCZ');
    } else if (Array.isArray(criteria.destinations)) {
      for (const c of criteria.destinations) {
        if (c !== originCode && !foundCodes.includes(c)) foundCodes.push(c);
      }
    }
  }

  // 3. Filtrar estritamente contra imagens já exibidas na conversa (zero repetição!)
  const visuals: DestinationVisual[] = [];
  const usedInThisTurn = new Set<string>(alreadyShownImages);

  for (const code of foundCodes) {
    const vis = getDestinationVisual(code);
    if (!vis) continue;
    if (usedInThisTurn.has(vis.image)) continue;
    usedInThisTurn.add(vis.image);
    visuals.push(vis);
    if (visuals.length >= 3) break;
  }

  return visuals;
}
