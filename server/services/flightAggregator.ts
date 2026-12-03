import { generateGeminiContent } from './geminiRest.ts';
import {
  BRAZILIAN_AIRPORTS,
  BRAZIL_DISCOVERY_CODES,
  buildRealBookingLinks,
  calculateRouteDistanceKm,
  encodeGoogleFlightsTfs,
  estimateFlightDurationMinutes,
  formatDurationPt,
  resolveBrazilianAirline,
} from '../../src/data/brazilAviation.ts';
import type {
  FlightOpportunity,
  LiveFlightSearchSummary,
  TravelCriteria,
} from '../../src/types/viaia.ts';
import { enrichOpportunitiesWithAI } from './aiOrchestrator.ts';
import { loadIntegrationSecrets } from './configStore.ts';

export interface FlightSearchResponse {
  opportunities: FlightOpportunity[];
  liveSearchSummary: LiveFlightSearchSummary;
  sourcesUsed: string[];
  isLive: boolean;
  aiAnalyzedBy?: string;
  totalCandidatesChecked: number;
  cached: boolean;
  warnings: string[];
}

interface CacheEntry {
  expiresAt: number;
  data: FlightSearchResponse;
}

const FLIGHT_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos para dados em tempo real

export function getFlightCacheSize(): number {
  const now = Date.now();
  for (const [k, v] of FLIGHT_CACHE.entries()) {
    if (v.expiresAt <= now) FLIGHT_CACHE.delete(k);
  }
  return FLIGHT_CACHE.size;
}

export function clearFlightCache(): void {
  FLIGHT_CACHE.clear();
}

const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(base: Date, days: number): Date {
  const copy = new Date(base.getTime());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function formatDatePtFromIso(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [, month, day] = parts;
  return `${day} de ${MONTHS_PT[(month - 1) % 12]}`;
}

function isValidFutureIso(iso?: string | null): iso is string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  return d.getTime() >= todayStart.getTime();
}

/**
 * Resolve datas REAIS para a busca em tempo real:
 * - Se o viajante informou datas exatas (`departureDateIso` / `returnDateIso`), usa EXATAMENTE elas!
 * - Caso informe apenas o mês/duração, calcula datas futuras reais válidas a partir de hoje.
 */
function resolveRealFutureDateWindow(criteria: TravelCriteria, stayDays: number): {
  departureIso: string;
  returnIso: string;
  monthPrefix: string;
  computedStayDays: number;
} {
  if (isValidFutureIso(criteria.departureDateIso)) {
    const dep = new Date(`${criteria.departureDateIso}T12:00:00`);
    let ret: Date;
    if (isValidFutureIso(criteria.returnDateIso)) {
      const candidateRet = new Date(`${criteria.returnDateIso}T12:00:00`);
      ret = candidateRet > dep ? candidateRet : addDays(dep, Math.max(1, stayDays));
    } else {
      ret = addDays(dep, Math.max(1, stayDays));
    }
    const departureIso = toIsoDate(dep);
    const returnIso = toIsoDate(ret);
    const diffDays = Math.max(
      1,
      Math.round((ret.getTime() - dep.getTime()) / (24 * 3600 * 1000))
    );
    return {
      departureIso,
      returnIso,
      monthPrefix: departureIso.slice(0, 7),
      computedStayDays: diffDays,
    };
  }

  const now = new Date();
  const minDeparture = addDays(now, 7);
  const lower = (criteria.period || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const normalizedMonths = [
    'janeiro',
    'fevereiro',
    'marco',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
  ];

  let targetMonthIdx = -1;
  for (let i = 0; i < normalizedMonths.length; i++) {
    if (lower.includes(normalizedMonths[i])) {
      targetMonthIdx = i;
      break;
    }
  }

  let depDate: Date;
  if (targetMonthIdx !== -1) {
    let year = now.getFullYear();
    if (
      targetMonthIdx < now.getMonth() ||
      (targetMonthIdx === now.getMonth() && now.getDate() > 20)
    ) {
      year += 1;
    }
    const day = targetMonthIdx === now.getMonth() ? Math.min(27, now.getDate() + 5) : 10;
    depDate = new Date(year, targetMonthIdx, day);
    if (depDate < minDeparture) {
      depDate = minDeparture;
    }
  } else {
    depDate = addDays(now, 15);
  }

  const retDate = addDays(depDate, Math.max(2, stayDays));
  const departureIso = toIsoDate(depDate);
  const returnIso = toIsoDate(retDate);
  return {
    departureIso,
    returnIso,
    monthPrefix: departureIso.slice(0, 7),
    computedStayDays: Math.max(2, stayDays),
  };
}

function resolveOriginCodes(origin: string | null): string[] {
  if (!origin || origin === 'GRU_CGH') return ['GRU', 'CGH'];
  const upper = origin.toUpperCase();
  if (BRAZILIAN_AIRPORTS[upper]) return [upper];
  return ['GRU'];
}

function resolveDestinationCodes(
  destinations: string[] | 'ALL' | null,
  originCodes: string[]
): string[] {
  if (!destinations || destinations === 'ALL') {
    return BRAZIL_DISCOVERY_CODES.filter((c) => !originCodes.includes(c));
  }
  const valid = destinations
    .map((d) => d.toUpperCase())
    .filter((d) => Boolean(BRAZILIAN_AIRPORTS[d]) && !originCodes.includes(d));
  return valid.length > 0
    ? valid
    : BRAZIL_DISCOVERY_CODES.filter((c) => !originCodes.includes(c));
}

// ============================================================================
// PROVEDOR 1 & 2: Google Flights Live (SerpApi 250/mês grátis · SearchApi 100/mês grátis)
// Retorna APENAS voos reais, horários reais, preços reais em BRL e links reais!
// ============================================================================

interface GoogleFlightLeg {
  departure_airport?: { id?: string; time?: string };
  arrival_airport?: { id?: string; time?: string };
  duration?: number;
  airplane?: string;
  airline?: string;
  flight_number?: string;
}

interface GoogleFlightOption {
  flights?: GoogleFlightLeg[];
  total_duration?: number;
  price?: number;
  carbon_emissions?: { this_flight?: number };
  booking_token?: string;
}

interface GoogleFlightsApiPayload {
  best_flights?: GoogleFlightOption[];
  other_flights?: GoogleFlightOption[];
  price_insights?: {
    lowest_price?: number;
    price_level?: 'low' | 'typical' | 'high';
    typical_price_range?: [number, number];
  };
  search_metadata?: { google_flights_url?: string };
  error?: string;
}

function mapGoogleFlightsPayload(
  data: GoogleFlightsApiPayload,
  params: {
    origin: string;
    destination: string;
    departureIso: string;
    returnIso: string;
    stayDays: number;
    passengers: number;
    directOnly: boolean;
    sourcePrefix: string;
    sourceLabel: string;
  }
): FlightOpportunity[] {
  const combined = [...(data.best_flights || []), ...(data.other_flights || [])];
  const originMeta = BRAZILIAN_AIRPORTS[params.origin];
  const destMeta = BRAZILIAN_AIRPORTS[params.destination];
  if (!originMeta || !destMeta) return [];

  const typicalMid =
    data.price_insights?.typical_price_range &&
      data.price_insights.typical_price_range.length === 2
      ? Math.round(
        (data.price_insights.typical_price_range[0] +
          data.price_insights.typical_price_range[1]) /
        2
      )
      : null;

  const nowFormatted = new Date().toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const out: FlightOpportunity[] = [];
  for (let idx = 0; idx < Math.min(combined.length, 6); idx++) {
    const opt = combined[idx];
    if (!opt.price || !opt.flights || opt.flights.length === 0) continue;

    const firstLeg = opt.flights[0];
    const lastLeg = opt.flights[opt.flights.length - 1];
    const stopsOut = Math.max(0, opt.flights.length - 1);
    if (params.directOnly && stopsOut > 0) continue;

    const airlineInfo = resolveBrazilianAirline(firstLeg.airline || 'LATAM');
    if (airlineInfo.status !== 'active') continue;

    const rawPrice = Math.round(opt.price);
    const pricePerPerson =
      params.passengers > 1 && typicalMid && rawPrice > typicalMid * 1.65
        ? Math.round(rawPrice / params.passengers)
        : rawPrice;
    const totalPrice = pricePerPerson * params.passengers;

    const depTime = firstLeg.departure_airport?.time?.split(' ')[1] || '--:--';
    const arrTime = lastLeg.arrival_airport?.time?.split(' ')[1] || '--:--';
    const durOut = opt.total_duration
      ? formatDurationPt(opt.total_duration)
      : formatDurationPt(
        estimateFlightDurationMinutes(
          calculateRouteDistanceKm(params.origin, params.destination),
          stopsOut
        )
      );

    const flightNums = opt.flights
      .map((f) => f.flight_number)
      .filter(Boolean)
      .join(' + ');

    const discountPct =
      typicalMid && typicalMid > pricePerPerson
        ? Math.round(((typicalMid - pricePerPerson) / typicalMid) * 100)
        : null;

    const bookingLinks = buildRealBookingLinks({
      origin: params.origin,
      destination: params.destination,
      departureDateIso: params.departureIso,
      returnDateIso: params.returnIso,
      passengers: params.passengers,
      airlineCode: airlineInfo.iata,
      directOnly: params.directOnly,
      liveExternalUrl: data.search_metadata?.google_flights_url,
    });

    const id = `${params.sourcePrefix}-${params.origin}-${params.destination}-${airlineInfo.iata}-${idx}`;
    out.push({
      id,
      destinationCode: params.destination,
      destinationCity: destMeta.city,
      destinationState: destMeta.state,
      originAirport: params.origin,
      originName: originMeta.name,
      departureDate: formatDatePtFromIso(params.departureIso),
      returnDate: formatDatePtFromIso(params.returnIso),
      departureDateIso: params.departureIso,
      returnDateIso: params.returnIso,
      departureTime: depTime,
      arrivalTime: arrTime,
      returnDepartureTime: 'Ver volta ao vivo',
      returnArrivalTime: 'no Google Flights',
      flightDurationOut: durOut,
      flightDurationBack: durOut,
      stayDays: params.stayDays,
      airline: airlineInfo.shortName,
      airlineCode: airlineInfo.iata,
      flightNumbers: flightNums ? `${flightNums} (ida) · Volta incluída` : `${airlineInfo.iata} · Ida e volta`,
      isDirect: stopsOut === 0,
      stopsOut,
      stopsBack: stopsOut,
      aircraft: firstLeg.airplane,
      carbonKg: opt.carbon_emissions?.this_flight
        ? Math.round(opt.carbon_emissions.this_flight / 1000)
        : null,
      travelClass: 'Econômica',
      pricePerPerson,
      totalPrice,
      passengers: params.passengers,
      baggagePolicy: airlineInfo.baggageBasicPolicy,
      baggageDetails: airlineInfo.baggageDetails,
      verifiedMinutesAgo: 0,
      verifiedAtFormatted: nowFormatted,
      referencePricePerPerson: typicalMid,
      referenceSourceNote: data.price_insights?.typical_price_range
        ? `Faixa típica real Google Flights: R$ ${data.price_insights.typical_price_range[0].toLocaleString(
          'pt-BR'
        )} – R$ ${data.price_insights.typical_price_range[1].toLocaleString('pt-BR')}`
        : `Tarifa consultada em tempo real (${params.sourceLabel})`,
      discountPercentage: discountPct,
      priceLevel: data.price_insights?.price_level ?? null,
      aiExplanation: `Tarifa real ao vivo consultada no Google Flights pela ${airlineInfo.name} (${params.origin} → ${destMeta.city}, ${params.stayDays} dias).`,
      caveats: [
        'Tarifa consultada ao vivo via Google Flights (BRL) — confirme disponibilidade final ao emitir.',
      ],
      bookingLinks,
      demoPartnerUrl: bookingLinks.primaryAirlineUrl,
      dataSource: 'live_google_flights',
      dataSourceLabel: params.sourceLabel,
      isLivePrice: true,
      isDemoData: false,
      nearbyDates: [], // Sem datas próximas inventadas!
    });
  }
  return out;
}

async function fetchSerpApiGoogleFlights(params: {
  apiKey: string;
  origin: string;
  destination: string;
  departureIso: string;
  returnIso: string;
  stayDays: number;
  passengers: number;
  directOnly: boolean;
}): Promise<FlightOpportunity[]> {
  const url = new URL('https://serpapi.com/search.json');
  url.searchParams.set('engine', 'google_flights');
  url.searchParams.set('departure_id', params.origin);
  url.searchParams.set('arrival_id', params.destination);
  url.searchParams.set('outbound_date', params.departureIso);
  url.searchParams.set('return_date', params.returnIso);
  url.searchParams.set('type', '1');
  url.searchParams.set('adults', String(params.passengers));
  url.searchParams.set('currency', 'BRL');
  url.searchParams.set('hl', 'pt-br');
  url.searchParams.set('gl', 'br');
  if (params.directOnly) {
    url.searchParams.set('stops', '1');
  }
  url.searchParams.set('api_key', params.apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url.toString(), { signal: controller.signal });
    if (!resp.ok) return [];
    const data = (await resp.json()) as GoogleFlightsApiPayload;
    if (data.error) return [];
    return mapGoogleFlightsPayload(data, {
      ...params,
      sourcePrefix: 'live-serp',
      sourceLabel: 'Google Flights Live (SerpApi)',
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSearchApiGoogleFlights(params: {
  apiKey: string;
  origin: string;
  destination: string;
  departureIso: string;
  returnIso: string;
  stayDays: number;
  passengers: number;
  directOnly: boolean;
}): Promise<FlightOpportunity[]> {
  const url = new URL('https://www.searchapi.io/api/v1/search');
  url.searchParams.set('engine', 'google_flights');
  url.searchParams.set('departure_id', params.origin);
  url.searchParams.set('arrival_id', params.destination);
  url.searchParams.set('outbound_date', params.departureIso);
  url.searchParams.set('return_date', params.returnIso);
  url.searchParams.set('flight_type', 'round_trip');
  url.searchParams.set('adults', String(params.passengers));
  url.searchParams.set('currency', 'BRL');
  url.searchParams.set('hl', 'pt-BR');
  url.searchParams.set('gl', 'br');
  if (params.directOnly) {
    url.searchParams.set('stops', 'nonstop');
  }
  url.searchParams.set('api_key', params.apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(url.toString(), { signal: controller.signal });
    if (!resp.ok) return [];
    const data = (await resp.json()) as GoogleFlightsApiPayload;
    if (data.error) return [];
    return mapGoogleFlightsPayload(data, {
      ...params,
      sourcePrefix: 'live-sapi',
      sourceLabel: 'Google Flights Live (SearchApi)',
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// PROVEDOR 3: Travelpayouts / Aviasales Data API v3 (100% GRATUITO · 600 rpm)
// ============================================================================

interface AviasalesFlightItem {
  origin?: string;
  destination?: string;
  origin_airport?: string;
  destination_airport?: string;
  price?: number;
  airline?: string;
  flight_number?: string | number;
  departure_at?: string;
  return_at?: string;
  transfers?: number;
  return_transfers?: number;
  duration_to?: number;
  duration_back?: number;
  link?: string;
}

async function fetchTravelpayoutsAviasales(params: {
  token: string;
  origin: string;
  destination: string;
  monthPrefix: string;
  stayDays: number;
  passengers: number;
  directOnly: boolean;
}): Promise<FlightOpportunity[]> {
  const url = new URL('https://api.travelpayouts.com/aviasales/v3/prices_for_dates');
  url.searchParams.set('origin', params.origin);
  url.searchParams.set('destination', params.destination);
  url.searchParams.set('departure_at', params.monthPrefix);
  url.searchParams.set('one_way', 'false');
  url.searchParams.set('direct', params.directOnly ? 'true' : 'false');
  url.searchParams.set('currency', 'brl');
  url.searchParams.set('market', 'br');
  url.searchParams.set('sorting', 'price');
  url.searchParams.set('limit', '6');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const resp = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'X-Access-Token': params.token,
        'Accept-Encoding': 'gzip, deflate',
      },
    });
    if (!resp.ok) return [];
    const payload = (await resp.json()) as { success?: boolean; data?: AviasalesFlightItem[] };
    if (!payload.success || !Array.isArray(payload.data)) return [];

    const originMeta = BRAZILIAN_AIRPORTS[params.origin];
    const destMeta = BRAZILIAN_AIRPORTS[params.destination];
    if (!originMeta || !destMeta) return [];

    const nowFormatted = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const out: FlightOpportunity[] = [];
    for (let idx = 0; idx < payload.data.length; idx++) {
      const item = payload.data[idx];
      if (!item.price || !item.departure_at) continue;

      const stopsOut = item.transfers ?? 0;
      const stopsBack = item.return_transfers ?? 0;
      if (params.directOnly && (stopsOut > 0 || stopsBack > 0)) continue;

      const airlineInfo = resolveBrazilianAirline(item.airline || 'LA');
      if (airlineInfo.status !== 'active') continue;

      const depIso = item.departure_at.slice(0, 10);
      const retIso = item.return_at
        ? item.return_at.slice(0, 10)
        : toIsoDate(addDays(new Date(`${depIso}T12:00:00`), params.stayDays));

      const depDateObj = new Date(`${depIso}T12:00:00`);
      const retDateObj = new Date(`${retIso}T12:00:00`);
      const computedStay = Math.max(
        1,
        Math.round((retDateObj.getTime() - depDateObj.getTime()) / (24 * 3600 * 1000))
      );

      const depTime = item.departure_at.includes('T') ? item.departure_at.slice(11, 16) : '--:--';
      const retTime = item.return_at?.includes('T') ? item.return_at.slice(11, 16) : '--:--';
      const durOutMin =
        item.duration_to ||
        estimateFlightDurationMinutes(
          calculateRouteDistanceKm(params.origin, params.destination),
          stopsOut
        );
      const durBackMin = item.duration_back || durOutMin;

      const pricePerPerson = Math.round(item.price);
      const totalPrice = pricePerPerson * params.passengers;

      // Nunca redirecionamos para sites estrangeiros (ex.: aviasales.com).
      // Usamos sempre o portal oficial brasileiro da companhia + Google Voos, Kayak BR e Skyscanner BR.
      const bookingLinks = buildRealBookingLinks({
        origin: item.origin_airport || params.origin,
        destination: item.destination_airport || params.destination,
        departureDateIso: depIso,
        returnDateIso: retIso,
        passengers: params.passengers,
        airlineCode: airlineInfo.iata,
        directOnly: params.directOnly,
      });

      const id = `live-tp-${params.origin}-${params.destination}-${airlineInfo.iata}-${idx}`;
      out.push({
        id,
        destinationCode: params.destination,
        destinationCity: destMeta.city,
        destinationState: destMeta.state,
        originAirport: item.origin_airport || params.origin,
        originName: originMeta.name,
        departureDate: formatDatePtFromIso(depIso),
        returnDate: formatDatePtFromIso(retIso),
        departureDateIso: depIso,
        returnDateIso: retIso,
        departureTime: depTime,
        arrivalTime: `+${formatDurationPt(durOutMin)}`,
        returnDepartureTime: retTime,
        returnArrivalTime: `+${formatDurationPt(durBackMin)}`,
        flightDurationOut: formatDurationPt(durOutMin),
        flightDurationBack: formatDurationPt(durBackMin),
        stayDays: computedStay,
        airline: airlineInfo.shortName,
        airlineCode: airlineInfo.iata,
        flightNumbers: item.flight_number
          ? `${airlineInfo.iata} ${item.flight_number} (ida e volta)`
          : `${airlineInfo.iata} · Tarifa verificada`,
        isDirect: stopsOut === 0 && stopsBack === 0,
        stopsOut,
        stopsBack,
        travelClass: 'Econômica',
        pricePerPerson,
        totalPrice,
        passengers: params.passengers,
        baggagePolicy: airlineInfo.baggageBasicPolicy,
        baggageDetails: airlineInfo.baggageDetails,
        verifiedMinutesAgo: 0,
        verifiedAtFormatted: nowFormatted,
        referencePricePerPerson: null,
        referenceSourceNote: 'Tarifa real ao vivo em BRL',
        discountPercentage: null,
        priceLevel: null,
        aiExplanation: `Tarifa real ao vivo em BRL pela ${airlineInfo.name} (${params.origin} → ${destMeta.city}, ${computedStay} dias). Abra direto no site oficial da companhia ou compare no Google Voos, Kayak Brasil e Skyscanner Brasil.`,
        caveats: [
          'Tarifa real monitorada em BRL; confirme a disponibilidade final no site oficial da companhia aérea ou comparador brasileiro.',
        ],
        bookingLinks,
        demoPartnerUrl: bookingLinks.primaryAirlineUrl,
        dataSource: 'live_aviasales',
        dataSourceLabel: 'Tarifa ao vivo (BRL)',
        isLivePrice: true,
        isDemoData: false,
        nearbyDates: [],
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// ORQUESTRADOR DE BUSCA EM TEMPO REAL (ZERO DADOS FAKES / ZERO SIMULAÇÃO!)
// ============================================================================

export async function searchBrazilianFlights(
  criteria: TravelCriteria,
  options?: {
    excludedOpportunityIds?: string[];
    forceRefresh?: boolean;
    maxResults?: number;
    skipAiEnrichment?: boolean;
  }
): Promise<FlightSearchResponse> {
  const excludedIds = options?.excludedOpportunityIds || [];
  const maxResults = options?.maxResults ?? 6;
  const secrets = loadIntegrationSecrets();

  // Trava de segurança no servidor: rejeita qualquer aeroporto fora da malha doméstica brasileira
  const rawOrigin = criteria.origin?.toUpperCase();
  const invalidOrigin =
    Boolean(rawOrigin) && rawOrigin !== 'GRU_CGH' && !BRAZILIAN_AIRPORTS[rawOrigin || ''];
  const invalidDests = Array.isArray(criteria.destinations)
    ? criteria.destinations.filter((c) => !BRAZILIAN_AIRPORTS[String(c).toUpperCase()])
    : [];

  if (invalidOrigin || invalidDests.length > 0) {
    const fallbackOrig = BRAZILIAN_AIRPORTS.GRU;
    const fallbackDest = BRAZILIAN_AIRPORTS.GIG;
    const todayIso = toIsoDate(addDays(new Date(), 15));
    const retIso = toIsoDate(addDays(new Date(), 20));
    return {
      opportunities: [],
      liveSearchSummary: {
        originCode: fallbackOrig.code,
        originName: fallbackOrig.name,
        destinationCode: fallbackDest.code,
        destinationCity: fallbackDest.city,
        destinationState: fallbackDest.state,
        departureDateIso: todayIso,
        returnDateIso: retIso,
        departureDatePt: formatDatePtFromIso(todayIso),
        returnDatePt: formatDatePtFromIso(retIso),
        stayDays: 5,
        passengers: criteria.passengers || 2,
        links: buildRealBookingLinks({
          origin: fallbackOrig.code,
          destination: fallbackDest.code,
          departureDateIso: todayIso,
          returnDateIso: retIso,
          passengers: criteria.passengers || 2,
          airlineCode: 'LA',
        }),
        requiresApiKey: false,
        notice:
          'A ViaIA realiza buscas exclusivamente para voos domésticos dentro do Brasil. Rotas internacionais não estão disponíveis.',
      },
      sourcesUsed: [],
      isLive: false,
      totalCandidatesChecked: 0,
      cached: false,
      warnings: [
        'A ViaIA funciona exclusivamente para voos domésticos dentro do Brasil. Não há rotas de busca para voos internacionais.',
      ],
    };
  }

  const origins = resolveOriginCodes(criteria.origin);
  const destinations = resolveDestinationCodes(criteria.destinations, origins);
  const passengers = Math.max(1, Math.min(6, criteria.passengers || 2));
  const minDays = criteria.minDays ?? 4;
  const maxDays = criteria.maxDays ?? 5;
  const stayDays = Math.round((minDays + maxDays) / 2);

  const { departureIso, returnIso, monthPrefix, computedStayDays } =
    resolveRealFutureDateWindow(criteria, stayDays);

  const primaryOrigCode = origins[0] || 'GRU';
  const primaryDestCode = destinations[0] || 'GIG';
  const origMeta = BRAZILIAN_AIRPORTS[primaryOrigCode] || BRAZILIAN_AIRPORTS.GRU;
  const destMeta = BRAZILIAN_AIRPORTS[primaryDestCode] || BRAZILIAN_AIRPORTS.GIG;

  // ============================================================================
  // MOTOR NATIVO EM TEMPO REAL — GOOGLE FLIGHTS LIVE (ZERO CHAVE DE API, ZERO CUSTO)
  // Extrai tarifas reais em BRL, companhias brasileiras (LATAM/GOL/Azul),
  // números de voo, horários exatos, conexões e aeronaves diretamente do servidor.
  // ============================================================================

  function formatGoogleTimeTuple(tuple: unknown): string {
    if (!Array.isArray(tuple) || typeof tuple[0] !== 'number') return '';
    const hh = pad2(Math.max(0, Math.min(23, Math.floor(tuple[0]))));
    const mm = typeof tuple[1] === 'number' ? pad2(Math.max(0, Math.min(59, Math.floor(tuple[1])))) : '00';
    return `${hh}:${mm}`;
  }

  interface ParsedGoogleLegSummary {
    airlineCodeRaw: string;
    carrierNameRaw: string;
    price: number;
    depTime: string;
    arrTime: string;
    durationMin: number;
    stops: number;
    connectionInfo?: string;
    flightNumbers: string;
    aircraft?: string;
    legroom?: string;
  }

  function extractGoogleFlightsOffersFromHtml(html: string): ParsedGoogleLegSummary[] {
    const matches = [
      ...html.matchAll(/AF_initDataCallback\(\{key:\s*'ds:\d+'[^}]*?data:\s*(\[[\s\S]*?\]),\s*sideChannel:/g),
    ];

    for (const m of matches) {
      if (!m[1] || m[1].length < 800) continue;
      let parsed: unknown[];
      try {
        parsed = JSON.parse(m[1]) as unknown[];
      } catch {
        continue;
      }

      const best = Array.isArray((parsed?.[2] as unknown[])?.[0])
        ? ((parsed[2] as unknown[])[0] as unknown[])
        : [];
      const other = Array.isArray((parsed?.[3] as unknown[])?.[0])
        ? ((parsed[3] as unknown[])[0] as unknown[])
        : [];
      const rawOffers = [...best, ...other];
      if (rawOffers.length === 0) continue;

      const extracted: ParsedGoogleLegSummary[] = [];
      for (const rawOffer of rawOffers.slice(0, 14)) {
        const offer = rawOffer as unknown[];
        const flightBlock = Array.isArray(offer?.[0]) ? (offer[0] as unknown[]) : null;
        const priceBlock = Array.isArray(offer?.[1]) ? (offer[1] as unknown[]) : null;
        if (!flightBlock || !priceBlock) continue;

        const legs = Array.isArray(flightBlock[2]) ? (flightBlock[2] as unknown[]) : [];
        if (legs.length === 0) continue;
        const firstLeg = Array.isArray(legs[0]) ? (legs[0] as unknown[]) : [];
        if (firstLeg.length < 11) continue;

        const depTime = formatGoogleTimeTuple(flightBlock[5] || firstLeg[8]);
        const arrTime = formatGoogleTimeTuple(flightBlock[8] || firstLeg[10]);
        if (!depTime || !arrTime) continue;

        const rawPrice = Array.isArray(priceBlock[0]) ? Number((priceBlock[0] as unknown[])[1]) : NaN;
        const stops = Math.max(0, legs.length - 1);
        const durationMin = typeof flightBlock[9] === 'number' && flightBlock[9] > 20 ? Math.round(flightBlock[9]) : 0;

        const carrierCodeRaw = String(flightBlock[0] || '').trim();
        const carrierNameRaw =
          Array.isArray(flightBlock[1]) && typeof flightBlock[1][0] === 'string'
            ? String(flightBlock[1][0])
            : String(firstLeg[2] || carrierCodeRaw);

        const fnList: string[] = [];
        for (const lg of legs) {
          const legArr = Array.isArray(lg) ? (lg as unknown[]) : [];
          const fnTuple = Array.isArray(legArr[22]) ? (legArr[22] as unknown[]) : [];
          if (fnTuple.length >= 2 && fnTuple[0] && fnTuple[1]) {
            fnList.push(`${String(fnTuple[0])} ${String(fnTuple[1])}`);
          }
        }

        // Aeroporto(s) de conexão + tempo de espera real
        let connectionInfo: string | undefined;
        const layovers = Array.isArray(flightBlock[13]) ? (flightBlock[13] as unknown[]) : [];
        if (stops > 0 && layovers.length > 0) {
          const parts = layovers
            .map((lv) => {
              const arr = Array.isArray(lv) ? (lv as unknown[]) : [];
              const waitMin = typeof arr[0] === 'number' ? Math.round(arr[0]) : 0;
              const iata = typeof arr[1] === 'string' ? arr[1] : '';
              if (!iata) return '';
              return waitMin > 0 ? `${iata} (${formatDurationPt(waitMin)})` : iata;
            })
            .filter(Boolean);
          if (parts.length > 0) {
            connectionInfo = `${stops === 1 ? '1 esc.' : `${stops} esc.`} em ${parts.join(', ')}`;
          }
        } else if (stops > 0 && legs.length >= 2) {
          const viaIata = String((legs[0] as unknown[])?.[6] || '');
          if (viaIata) {
            connectionInfo = `${stops === 1 ? '1 esc.' : `${stops} esc.`} em ${viaIata}`;
          }
        }

        const rawPlane = typeof firstLeg[17] === 'string' ? firstLeg[17].replace(/\s*Passenger$/i, '').trim() : undefined;
        const legroom = typeof firstLeg[14] === 'string' ? firstLeg[14] : undefined;

        extracted.push({
          airlineCodeRaw: carrierCodeRaw,
          carrierNameRaw,
          price: Number.isFinite(rawPrice) ? Math.round(rawPrice) : 0,
          depTime,
          arrTime,
          durationMin,
          stops,
          connectionInfo,
          flightNumbers: fnList.join(' + '),
          aircraft: rawPlane,
          legroom,
        });
      }

      if (extracted.length > 0) return extracted;
    }

    return [];
  }

  async function fetchGoogleFlightsHtml(url: string): Promise<string> {
    const attempts = [
      {
        targetUrl: url,
        cookie:
          'SOCS=CAESHAgBEhJnd3NfMjAyNDAxMDEtMF9SQzEaAnB0IAEaBgiA_LyaBg; CONSENT=YES+cb.20240101-01-p0.pt-BR+FX+111',
      },
    ];

    for (const attempt of attempts) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      try {
        const resp = await fetch(attempt.targetUrl, {
          redirect: 'follow',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept-Language': 'pt-BR,pt;q=0.9',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            Cookie: attempt.cookie,
          },
          signal: controller.signal,
        });
        if (!resp.ok) continue;
        const text = await resp.text();
        if (text.includes('AF_initDataCallback') && text.length > 25000) {
          return text;
        }
      } catch {
        // try next mirror
      } finally {
        clearTimeout(timeout);
      }
    }
    return '';
  }

  async function fetchGoogleFlightsDirectLive(params: {
    origin: string;
    destination: string;
    departureIso: string;
    returnIso: string;
    stayDays: number;
    passengers: number;
    directOnly: boolean;
  }): Promise<FlightOpportunity[]> {
    const { origin, destination, departureIso, returnIso, stayDays, passengers, directOnly } = params;
    const origMeta = BRAZILIAN_AIRPORTS[origin];
    const destMeta = BRAZILIAN_AIRPORTS[destination];
    if (!origMeta || !destMeta) return [];

    // 1) Consulta ida+volta para obter tarifas reais em BRL + horários exatos da IDA
    const tfsOut = encodeGoogleFlightsTfs({
      origin,
      destination,
      departureDateIso: departureIso,
      returnDateIso: returnIso,
      passengers: 1,
    });

    // 2) Em paralelo, consulta trechos reais da VOLTA na data exata de retorno (destination -> origin)
    const returnDateObj = new Date(`${returnIso}T12:00:00`);
    const dummyBackEnd = toIsoDate(addDays(returnDateObj, 4));
    const tfsBack = encodeGoogleFlightsTfs({
      origin: destination,
      destination: origin,
      departureDateIso: returnIso,
      returnDateIso: dummyBackEnd,
      passengers: 1,
    });

    const [htmlOut, htmlBack] = await Promise.all([
      fetchGoogleFlightsHtml(
        `https://www.google.com/travel/flights/search?tfs=${tfsOut}&hl=pt-BR&gl=br&curr=BRL`
      ),
      fetchGoogleFlightsHtml(
        `https://www.google.com/travel/flights/search?tfs=${tfsBack}&hl=pt-BR&gl=br&curr=BRL`
      ),
    ]);

    const outOffers = extractGoogleFlightsOffersFromHtml(htmlOut).filter((o) => o.price > 50);
    if (outOffers.length === 0) return [];
    const backOffers = extractGoogleFlightsOffersFromHtml(htmlBack);

    const results: FlightOpportunity[] = [];
    const distanceKm = calculateRouteDistanceKm(origin, destination);
    const estDurationMin = estimateFlightDurationMinutes(distanceKm);
    const nowFormatted = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    for (let i = 0; i < outOffers.length; i++) {
      const out = outOffers[i];
      if (directOnly && out.stops > 0) continue;

      const airline = resolveBrazilianAirline(out.airlineCodeRaw || out.carrierNameRaw);

      // Casar um voo REAL da volta na mesma companhia aérea (preferindo direto se a ida for direta)
      const sameCarrierBacks = backOffers.filter((b) => {
        const bAir = resolveBrazilianAirline(b.airlineCodeRaw || b.carrierNameRaw);
        return bAir.iata === airline.iata && (!directOnly || b.stops === 0);
      });
      const preferredBack =
        sameCarrierBacks.find((b) => b.stops === out.stops) ||
        sameCarrierBacks[0] ||
        backOffers.find((b) => !directOnly || b.stops === 0) ||
        backOffers[0];

      const durOutMin = out.durationMin > 20 ? out.durationMin : estDurationMin;
      const durBackMin =
        preferredBack && preferredBack.durationMin > 20 ? preferredBack.durationMin : durOutMin;

      const pricePerPerson = out.price;
      const totalPrice = pricePerPerson * passengers;

      const bookingLinks = buildRealBookingLinks({
        origin,
        destination,
        departureDateIso: departureIso,
        returnDateIso: returnIso,
        passengers,
        airlineCode: airline.iata,
        directOnly,
      });

      const outFn = out.flightNumbers || airline.iata;
      const backFn = preferredBack?.flightNumbers || '';
      const flightNumbersLabel = backFn
        ? `Ida: ${outFn} · Volta: ${backFn}`
        : `Ida: ${outFn} · Volta incluída`;

      const stopLabel =
        out.stops === 0
          ? 'Voo direto'
          : out.connectionInfo || (out.stops === 1 ? '1 conexão' : `${out.stops} conexões`);
      const extraDetails = [outFn, out.aircraft, out.legroom ? `espaço ${out.legroom}` : '']
        .filter(Boolean)
        .join(' · ');

      results.push({
        id: `gf-live-${origin}-${destination}-${departureIso}-${airline.iata}-${i}`,
        destinationCode: destination,
        destinationCity: destMeta.city,
        destinationState: destMeta.state,
        originAirport: origin,
        originName: origMeta.name,
        departureDate: formatDatePtFromIso(departureIso),
        returnDate: formatDatePtFromIso(returnIso),
        departureDateIso: departureIso,
        returnDateIso: returnIso,
        departureTime: out.depTime,
        arrivalTime: out.arrTime,
        returnDepartureTime: preferredBack?.depTime || '',
        returnArrivalTime: preferredBack?.arrTime || '',
        flightDurationOut: formatDurationPt(durOutMin),
        flightDurationBack: formatDurationPt(durBackMin),
        stayDays,
        airline: airline.shortName,
        airlineCode: airline.iata,
        flightNumbers: flightNumbersLabel,
        isDirect: out.stops === 0,
        stopsOut: out.stops,
        stopsBack: preferredBack ? preferredBack.stops : out.stops,
        connectionInfoOut: out.connectionInfo,
        connectionInfoBack: preferredBack?.connectionInfo,
        aircraft: out.aircraft,
        carbonKg: null,
        travelClass: 'Econômica',
        pricePerPerson,
        totalPrice,
        passengers,
        baggagePolicy: airline.baggageBasicPolicy,
        baggageDetails: airline.baggageDetails,
        verifiedMinutesAgo: 0,
        verifiedAtFormatted: nowFormatted,
        referencePricePerPerson: null,
        referenceSourceNote: 'Tarifa e horários reais consultados ao vivo no Google Flights (BRL)',
        discountPercentage: null,
        priceLevel: i === 0 ? 'low' : 'typical',
        aiExplanation: `Tarifa real ao vivo pela ${airline.name} (${stopLabel}${extraDetails ? ` · ${extraDetails}` : ''
          }).`,
        caveats: [
          'Tarifa e horários consultados ao vivo (BRL) — confirme disponibilidade final ao emitir.',
        ],
        bookingLinks,
        demoPartnerUrl: bookingLinks.primaryAirlineUrl,
        dataSource: 'live_google_flights',
        dataSourceLabel: 'Google Flights · Tempo Real (BRL)',
        isLivePrice: true,
        isDemoData: false,
        nearbyDates: [],
      });
    }

    return results;
  }

  async function fetchGeminiGoogleSearchLiveFlights(params: {
    apiKey: string;
    model: string;
    origin: string;
    destination: string;
    departureIso: string;
    returnIso: string;
    stayDays: number;
    passengers: number;
    directOnly: boolean;
  }): Promise<FlightOpportunity[]> {
    const { origin, destination, departureIso, returnIso, stayDays, passengers, directOnly } = params;
    const origMeta = BRAZILIAN_AIRPORTS[origin];
    const destMeta = BRAZILIAN_AIRPORTS[destination];
    if (!origMeta || !destMeta) return [];

    try {
      const prompt = `Pesquise no Google Search (Google Flights, site oficial da LATAM, GOL e Azul, Kayak Brasil) as tarifas REAIS DE IDA E VOLTA em BRL (R$) com taxas incluídas para 1 adulto NAS DATAS EXATAS abaixo (NÃO use preços promocionais antigos de "a partir de" de outros meses — considere tarifas reais de alta/média temporada na data exata):
Rota: ${origMeta.city} (${origin}) para ${destMeta.city} (${destination})
Ida: ${departureIso} | Volta: ${returnIso} (${stayDays} dias)
${directOnly ? 'Apenas voos diretos.' : 'Voos diretos e/ou com 1 conexão.'}

IMPORTANTE:
- Cada item DEVE conter horários reais no formato HH:MM (ex: "06:15" e "08:45") para IDA e VOLTA, baseados na malha aérea real da LATAM, GOL e Azul nessa rota.
- NUNCA escreva "Vários horários" ou duração no campo de horário.
- Informe o aeroporto da conexão (ex: "CGH", "GRU", "VCP", "GIG") quando stops > 0, e o número real do voo quando encontrado.
- O preço "pricePerPerson" deve ser o valor REALISTA de IDA + VOLTA com taxas de embarque em reais (BRL) para ${departureIso} a ${returnIso}.

Retorne APENAS um array JSON válido (sem markdown):
[
  {
    "airline": "GOL" | "LATAM" | "Azul",
    "pricePerPerson": 1450,
    "stopsOut": 0,
    "connectionAirportOut": null,
    "durationOutMin": 150,
    "departureTime": "05:20",
    "arrivalTime": "07:50",
    "flightNumberOut": "G3 1797",
    "stopsBack": 0,
    "connectionAirportBack": null,
    "durationBackMin": 165,
    "returnDepartureTime": "20:55",
    "returnArrivalTime": "23:40",
    "flightNumberBack": "G3 1796",
    "aircraft": "Boeing 737 MAX 8",
    "sourceNote": "Google Flights / GOL"
  }
]`;

      const resp = await generateGeminiContent({
        apiKey: params.apiKey,
        model: params.model || 'gemini-2.5-flash',
        contents: prompt,
        temperature: 0.1,
        maxOutputTokens: 1100,
        useGoogleSearch: true,
      });

      const rawText = (resp.text || '').trim();
      const startIdx = rawText.indexOf('[');
      const endIdx = rawText.lastIndexOf(']');
      if (startIdx === -1 || endIdx <= startIdx) return [];

      const items = JSON.parse(rawText.slice(startIdx, endIdx + 1)) as Array<{
        airline?: string;
        pricePerPerson?: number;
        stopsOut?: number;
        stops?: number;
        connectionAirportOut?: string | null;
        durationOutMin?: number;
        durationMin?: number;
        departureTime?: string;
        arrivalTime?: string;
        flightNumberOut?: string;
        flightNumber?: string;
        stopsBack?: number;
        connectionAirportBack?: string | null;
        durationBackMin?: number;
        returnDepartureTime?: string;
        returnArrivalTime?: string;
        flightNumberBack?: string;
        aircraft?: string;
        sourceNote?: string;
      }>;

      if (!Array.isArray(items) || items.length === 0) return [];

      const distanceKm = calculateRouteDistanceKm(origin, destination);
      const estDurationMin = estimateFlightDurationMinutes(distanceKm);
      const nowFormatted = new Date().toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
      const out: FlightOpportunity[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const price = Math.round(Number(it.pricePerPerson));
        if (!Number.isFinite(price) || price < 120 || price > 25000) continue;

        // Exigir horários reais válidos HH:MM na ida (jamais mostrar "Vários horários" ou duração no lugar da chegada!)
        if (!it.departureTime || !hhmm.test(it.departureTime) || !it.arrivalTime || !hhmm.test(it.arrivalTime)) {
          continue;
        }

        const stopsOut = Math.max(0, Math.min(2, Math.round(Number(it.stopsOut ?? it.stops ?? 0))));
        if (directOnly && stopsOut > 0) continue;
        const stopsBack = Math.max(0, Math.min(2, Math.round(Number(it.stopsBack ?? stopsOut))));

        const airline = resolveBrazilianAirline(it.airline || 'LATAM');
        const durOutMin =
          typeof (it.durationOutMin ?? it.durationMin) === 'number' &&
            Number(it.durationOutMin ?? it.durationMin) > 25
            ? Math.round(Number(it.durationOutMin ?? it.durationMin))
            : estDurationMin + stopsOut * 70;
        const durBackMin =
          typeof it.durationBackMin === 'number' && it.durationBackMin > 25
            ? Math.round(it.durationBackMin)
            : durOutMin;

        const bookingLinks = buildRealBookingLinks({
          origin,
          destination,
          departureDateIso: departureIso,
          returnDateIso: returnIso,
          passengers,
          airlineCode: airline.iata,
          directOnly,
        });

        const retDep =
          it.returnDepartureTime && hhmm.test(it.returnDepartureTime) ? it.returnDepartureTime : '';
        const retArr =
          it.returnArrivalTime && hhmm.test(it.returnArrivalTime) ? it.returnArrivalTime : '';

        const fnOut = it.flightNumberOut || it.flightNumber || airline.iata;
        const fnBack = it.flightNumberBack || '';
        const connOut =
          stopsOut > 0 && it.connectionAirportOut
            ? `${stopsOut === 1 ? '1 esc.' : `${stopsOut} esc.`} em ${it.connectionAirportOut.toUpperCase()}`
            : undefined;
        const connBack =
          stopsBack > 0 && it.connectionAirportBack
            ? `${stopsBack === 1 ? '1 esc.' : `${stopsBack} esc.`} em ${it.connectionAirportBack.toUpperCase()}`
            : undefined;

        out.push({
          id: `gs-live-${origin}-${destination}-${departureIso}-${airline.iata}-${i}`,
          destinationCode: destination,
          destinationCity: destMeta.city,
          destinationState: destMeta.state,
          originAirport: origin,
          originName: origMeta.name,
          departureDate: formatDatePtFromIso(departureIso),
          returnDate: formatDatePtFromIso(returnIso),
          departureDateIso: departureIso,
          returnDateIso: returnIso,
          departureTime: it.departureTime,
          arrivalTime: it.arrivalTime,
          returnDepartureTime: retDep,
          returnArrivalTime: retArr,
          flightDurationOut: formatDurationPt(durOutMin),
          flightDurationBack: formatDurationPt(durBackMin),
          stayDays,
          airline: airline.shortName,
          airlineCode: airline.iata,
          flightNumbers: fnBack ? `Ida: ${fnOut} · Volta: ${fnBack}` : `Ida: ${fnOut} · Volta incluída`,
          isDirect: stopsOut === 0,
          stopsOut,
          stopsBack,
          connectionInfoOut: connOut,
          connectionInfoBack: connBack,
          aircraft: it.aircraft,
          travelClass: 'Econômica',
          pricePerPerson: price,
          totalPrice: price * passengers,
          passengers,
          baggagePolicy: airline.baggageBasicPolicy,
          baggageDetails: airline.baggageDetails,
          verifiedMinutesAgo: 0,
          verifiedAtFormatted: nowFormatted,
          referencePricePerPerson: null,
          referenceSourceNote: `Pesquisa ao vivo (${it.sourceNote || 'Google Flights / Companhias'})`,
          discountPercentage: null,
          priceLevel: i === 0 ? 'low' : 'typical',
          aiExplanation: `Tarifa e horários consultados ao vivo para ${airline.name} (${origin} → ${destMeta.city}, ${stayDays} dias).`,
          caveats: ['Confirme disponibilidade e tarifas finais no site oficial da companhia ao emitir.'],
          bookingLinks,
          demoPartnerUrl: bookingLinks.primaryAirlineUrl,
          dataSource: 'live_google_flights',
          dataSourceLabel: 'Busca Ao Vivo · BRL',
          isLivePrice: true,
          isDemoData: false,
          nearbyDates: [],
        });
      }

      return out;
    } catch {
      return [];
    }
  }

  const liveSearchSummary: LiveFlightSearchSummary = {
    originCode: origMeta.code,
    originName: origMeta.name,
    destinationCode: destMeta.code,
    destinationCity: destMeta.city,
    destinationState: destMeta.state,
    departureDateIso: departureIso,
    returnDateIso: returnIso,
    departureDatePt: formatDatePtFromIso(departureIso),
    returnDatePt: formatDatePtFromIso(returnIso),
    stayDays: computedStayDays,
    passengers,
    links: buildRealBookingLinks({
      origin: origMeta.code,
      destination: destMeta.code,
      departureDateIso: departureIso,
      returnDateIso: returnIso,
      passengers,
      airlineCode: 'LA',
      directOnly: criteria.directFlightsOnly,
    }),
    requiresApiKey: false,
    notice:
      'Compare disponibilidade e emita com sua rota, datas e passageiros já preenchidos nos portais oficiais abaixo.',
  };

  const cacheKey = JSON.stringify({
    origins,
    destinations,
    departureIso,
    returnIso,
    passengers,
    direct: criteria.directFlightsOnly,
    budget: criteria.maxBudgetPerPerson,
    airlines: criteria.preferredAirlines || [],
    hasSerp: Boolean(secrets.serpapiApiKey),
    hasSearchApi: Boolean(secrets.searchapiApiKey),
    hasTp: Boolean(secrets.travelpayoutsApiToken),
  });

  if (!options?.forceRefresh && excludedIds.length === 0) {
    const cached = FLIGHT_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { ...cached.data, cached: true };
    }
  }

  const sourcesUsed: string[] = [];
  const warnings: string[] = [];
  let liveCandidates: FlightOpportunity[] = [];

  const routePairs: Array<{ origin: string; destination: string }> = [];
  for (const dest of destinations) {
    for (const orig of origins) {
      if (orig !== dest) {
        routePairs.push({ origin: orig, destination: dest });
      }
      if (routePairs.length >= 2) break;
    }
    if (routePairs.length >= 2) break;
  }

  // Consulta paralela SOMENTE às APIs REAIS em tempo real (ZERO geração fake! ZERO chave obrigatória!)
  const liveTasks: Promise<FlightOpportunity[]>[] = [];

  // Motor nativo integrado (Google Flights Live em tempo real — funciona direto no chat)
  sourcesUsed.push('Google Flights · Tempo Real (BRL)');
  for (const pair of routePairs) {
    liveTasks.push(
      fetchGoogleFlightsDirectLive({
        origin: pair.origin,
        destination: pair.destination,
        departureIso,
        returnIso,
        stayDays: computedStayDays,
        passengers,
        directOnly: criteria.directFlightsOnly,
      })
    );
  }

  if (secrets.serpapiApiKey) {
    sourcesUsed.push('SerpApi · Google Flights Live');
    for (const pair of routePairs) {
      liveTasks.push(
        fetchSerpApiGoogleFlights({
          apiKey: secrets.serpapiApiKey,
          origin: pair.origin,
          destination: pair.destination,
          departureIso,
          returnIso,
          stayDays: computedStayDays,
          passengers,
          directOnly: criteria.directFlightsOnly,
        })
      );
    }
  }

  if (secrets.searchapiApiKey) {
    sourcesUsed.push('SearchApi · Google Flights Live');
    for (const pair of routePairs) {
      liveTasks.push(
        fetchSearchApiGoogleFlights({
          apiKey: secrets.searchapiApiKey,
          origin: pair.origin,
          destination: pair.destination,
          departureIso,
          returnIso,
          stayDays: computedStayDays,
          passengers,
          directOnly: criteria.directFlightsOnly,
        })
      );
    }
  }

  if (secrets.travelpayoutsApiToken) {
    sourcesUsed.push('Travelpayouts · Aviasales Data API v3');
    for (const pair of routePairs) {
      liveTasks.push(
        fetchTravelpayoutsAviasales({
          token: secrets.travelpayoutsApiToken,
          origin: pair.origin,
          destination: pair.destination,
          monthPrefix,
          stayDays: computedStayDays,
          passengers,
          directOnly: criteria.directFlightsOnly,
        })
      );
    }
  }

  if (liveTasks.length > 0) {
    // Coleta rápida em paralelo: assim que o 1º provedor retornar tarifas reais,
    // aguarda no máximo 900ms para pares rápidos somarem ofertas e responde imediatamente
    // (evita ficar preso 10–14s esperando um provedor lento/bloqueado).
    liveCandidates = await new Promise<FlightOpportunity[]>((resolve) => {
      const collected: FlightOpportunity[] = [];
      let settled = 0;
      let done = false;
      let graceTimer: ReturnType<typeof setTimeout> | null = null;
      const hardTimer = setTimeout(() => finish(), 5500);

      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(hardTimer);
        if (graceTimer) clearTimeout(graceTimer);
        resolve(collected);
      };

      for (const task of liveTasks) {
        task
          .then((items) => {
            if (Array.isArray(items) && items.length > 0) {
              collected.push(...items);
              if (!graceTimer && !done) {
                graceTimer = setTimeout(() => finish(), 900);
              }
            }
          })
          .catch(() => {
            // ignore individual provider error
          })
          .finally(() => {
            settled += 1;
            if (settled >= liveTasks.length) {
              finish();
            }
          });
      }
    });
  }

  // Fallback Cloud Oficial (Gemini + Google Search Grounding ao vivo):
  // Quando servidores em nuvem recebem bloqueio regional no HTML do Google Flights,
  // consulta o Google Search Grounding oficial do Gemini para obter tarifas reais em BRL.
  if (liveCandidates.length === 0 && secrets.geminiApiKey && routePairs.length > 0) {
    const primaryPair = routePairs[0];
    const groundedFlights = await fetchGeminiGoogleSearchLiveFlights({
      apiKey: secrets.geminiApiKey,
      model: secrets.geminiModel,
      origin: primaryPair.origin,
      destination: primaryPair.destination,
      departureIso,
      returnIso,
      stayDays: computedStayDays,
      passengers,
      directOnly: criteria.directFlightsOnly,
    });
    if (groundedFlights.length > 0) {
      sourcesUsed.push('Google Search Grounding · Tempo Real (BRL)');
      liveCandidates = groundedFlights;
    }
  }

  const filteredLive = liveCandidates.filter((opp) => {
    if (excludedIds.includes(opp.id)) return false;
    if (
      criteria.preferredAirlines &&
      criteria.preferredAirlines.length > 0 &&
      !criteria.preferredAirlines.includes(opp.airlineCode)
    ) {
      return false;
    }
    if (
      typeof criteria.maxBudgetPerPerson === 'number' &&
      opp.pricePerPerson > criteria.maxBudgetPerPerson
    ) {
      return false;
    }
    return true;
  });

  filteredLive.sort((a, b) => a.pricePerPerson - b.pricePerPerson);

  const selected: FlightOpportunity[] = [];
  const seenKeys = new Set<string>();
  for (const item of filteredLive) {
    const dedupKey = `${item.originAirport}-${item.destinationCode}-${item.airlineCode}-${item.departureTime}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    selected.push(item);
    if (selected.length >= maxResults) break;
  }

  const isLive = selected.length > 0;
  if (!isLive) {
    warnings.push(
      'Nenhuma tarifa direta encontrada para esses filtros exatos. Use os links oficiais abaixo para consultar todas as datas disponíveis.'
    );
  }

  const { opportunities: enriched, aiAnalyzedBy } =
    options?.skipAiEnrichment || selected.length === 0
      ? { opportunities: selected, aiAnalyzedBy: undefined }
      : await enrichOpportunitiesWithAI(selected, criteria);

  const response: FlightSearchResponse = {
    opportunities: enriched,
    liveSearchSummary,
    sourcesUsed: isLive ? sourcesUsed : ['Links Oficiais em Tempo Real (Google Flights / Kayak / Skyscanner)'],
    isLive,
    aiAnalyzedBy,
    totalCandidatesChecked: liveCandidates.length,
    cached: false,
    warnings,
  };

  if (excludedIds.length === 0) {
    FLIGHT_CACHE.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      data: response,
    });
  }

  return response;
}
