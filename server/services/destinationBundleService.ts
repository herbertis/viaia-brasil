import { generateGeminiContent } from './geminiRest.ts';
import { BRAZILIAN_AIRPORTS } from '../../src/data/brazilAviation.ts';
import type {
  BarSpot,
  DestinationCompleteBundle,
  DestinationDealsLinks,
  DestinationPhoto,
  DestinationWeather,
  DestinationWeatherDay,
  HotelBookingLinks,
  HotelOption,
  ItineraryDayPlan,
  MapPoiPin,
  RestaurantSpot,
  SafetyGuide,
  TourExperience,
  TripBudgetDefaults,
} from '../../src/types/viaia.ts';
import { loadIntegrationSecrets } from './configStore.ts';

interface BundleCacheEntry {
  expiresAt: number;
  data: DestinationCompleteBundle;
}

const BUNDLE_CACHE = new Map<string, BundleCacheEntry>();
const BUNDLE_TTL_MS = 20 * 60 * 1000;

function googleMapsSearchUrl(name: string, city: string, state: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${name} ${city} ${state} Brasil`
  )}`;
}

// ============================================================================
// 1. CLIMA AO VIVO — Open-Meteo API (100% GRÁTIS, SEM CHAVE DE API)
// ============================================================================

function decodeWmoCode(code: number): {
  condition: string;
  icon: 'sun' | 'partly' | 'cloud' | 'rain' | 'storm';
} {
  if (code === 0) return { condition: 'Céu limpo', icon: 'sun' };
  if (code <= 2) return { condition: 'Sol entre nuvens', icon: 'partly' };
  if (code === 3) return { condition: 'Nublado', icon: 'cloud' };
  if (code >= 45 && code <= 48) return { condition: 'Neblina leve', icon: 'cloud' };
  if (code >= 51 && code <= 67) return { condition: 'Chuva passageira', icon: 'rain' };
  if (code >= 80 && code <= 82) return { condition: 'Pancadas de chuva', icon: 'rain' };
  if (code >= 95) return { condition: 'Trovoadas', icon: 'storm' };
  return { condition: 'Parcialmente nublado', icon: 'partly' };
}

function formatWeekdayPt(iso: string): string {
  const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso.slice(5);
  return `${days[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}`;
}

export async function fetchLiveBrazilWeather(destinationCode: string): Promise<DestinationWeather> {
  const ap = BRAZILIAN_AIRPORTS[destinationCode] || BRAZILIAN_AIRPORTS.MCZ;

  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${ap.lat}&longitude=${ap.lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=auto&forecast_days=5`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2400);

  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error(`Open-Meteo HTTP ${resp.status}`);
    const payload = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };

    const curr = payload.current || {};
    const decodedNow = decodeWmoCode(curr.weather_code ?? 1);
    const times = payload.daily?.time || [];
    const forecast: DestinationWeatherDay[] = times.slice(0, 5).map((dateIso, i) => {
      const dec = decodeWmoCode(payload.daily?.weather_code?.[i] ?? 1);
      return {
        dateIso,
        weekday: i === 0 ? 'Hoje' : formatWeekdayPt(dateIso),
        tempMax: Math.round(payload.daily?.temperature_2m_max?.[i] ?? 29),
        tempMin: Math.round(payload.daily?.temperature_2m_min?.[i] ?? 22),
        condition: dec.condition,
        icon: dec.icon,
        rainChancePct: Math.round(payload.daily?.precipitation_probability_max?.[i] ?? 15),
      };
    });

    return {
      city: ap.city,
      temperatureNow: Math.round(curr.temperature_2m ?? 28),
      feelsLike: Math.round(curr.apparent_temperature ?? 29),
      humidityPct: Math.round(curr.relative_humidity_2m ?? 70),
      windKmh: Math.round(curr.wind_speed_10m ?? 14),
      condition: decodedNow.condition,
      icon: decodedNow.icon,
      isLive: true,
      forecast,
    };
  } catch {
    const warmRegions = ['Nordeste', 'Norte'];
    const baseTemp = warmRegions.includes(ap.region) ? 29 : ap.region === 'Sul' ? 22 : 25;
    return {
      city: ap.city,
      temperatureNow: baseTemp,
      feelsLike: baseTemp + 1,
      humidityPct: 68,
      windKmh: 15,
      condition: 'Sol entre nuvens',
      icon: 'partly',
      isLive: false,
      forecast: [
        { dateIso: '', weekday: 'Hoje', tempMax: baseTemp + 2, tempMin: baseTemp - 5, condition: 'Sol entre nuvens', icon: 'partly', rainChancePct: 15 },
        { dateIso: '', weekday: 'Amanhã', tempMax: baseTemp + 3, tempMin: baseTemp - 4, condition: 'Céu limpo', icon: 'sun', rainChancePct: 10 },
        { dateIso: '', weekday: 'Dia 3', tempMax: baseTemp + 1, tempMin: baseTemp - 5, condition: 'Sol entre nuvens', icon: 'partly', rainChancePct: 20 },
        { dateIso: '', weekday: 'Dia 4', tempMax: baseTemp + 2, tempMin: baseTemp - 5, condition: 'Céu limpo', icon: 'sun', rainChancePct: 10 },
      ],
    };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// 2. RESTAURANTES & BARES AO VIVO — OpenStreetMap Overpass API (100% GRÁTIS)
//    Sem necessidade de API key: consulta estabelecimentos reais por GPS!
// ============================================================================

// Coordenadas reais do centro urbano/turístico (evita cair na pista do aeroporto no mapa e no Overpass!)
const TOURIST_CORE_COORDS: Record<string, { lat: number; lon: number }> = {
  MCZ: { lat: -9.6658, lon: -35.7022 }, // Ponta Verde / Pajuçara
  REC: { lat: -8.1194, lon: -34.8961 }, // Boa Viagem
  SSA: { lat: -13.0103, lon: -38.5326 }, // Barra / Rio Vermelho
  GIG: { lat: -22.9844, lon: -43.2044 }, // Ipanema / Copacabana
  SDU: { lat: -22.9844, lon: -43.2044 },
  FLN: { lat: -27.6038, lon: -48.4658 }, // Lagoa da Conceição
  POA: { lat: -29.3788, lon: -50.874 }, // Gramado Centro
  FOR: { lat: -3.7263, lon: -38.4945 }, // Meireles / Beira-Mar
  NAT: { lat: -5.8842, lon: -35.1712 }, // Ponta Negra
  BPS: { lat: -16.4497, lon: -39.0647 }, // Porto Seguro
  RAO: { lat: -21.1775, lon: -47.8103 }, // Centro / Pinguim Ribeirão Preto
  SJP: { lat: -20.8197, lon: -49.3794 }, // São José do Rio Preto Centro
  GRU: { lat: -23.5614, lon: -46.6559 }, // Av. Paulista, São Paulo
  CGH: { lat: -23.5614, lon: -46.6559 },
  VCP: { lat: -22.9056, lon: -47.0608 }, // Cambuí / Centro Campinas
  CNF: { lat: -19.9321, lon: -43.9378 }, // Savassi / Lourdes BH
  PLU: { lat: -19.9321, lon: -43.9378 },
  UDI: { lat: -18.9186, lon: -48.2772 }, // Uberlândia Centro
  CWB: { lat: -25.429, lon: -49.2671 }, // Batel / Centro Curitiba
  BSB: { lat: -15.7939, lon: -47.8828 }, // Plano Piloto Brasília
  GYN: { lat: -16.6869, lon: -49.2648 }, // Setor Bueno / Marista Goiânia
  CGB: { lat: -15.601, lon: -56.0974 }, // Cuiabá Centro
  CGR: { lat: -20.4697, lon: -54.6201 }, // Campo Grande Centro
  VIX: { lat: -20.2976, lon: -40.2958 }, // Praia do Canto Vitória
  LDB: { lat: -23.3103, lon: -51.1628 }, // Londrina / Lago Igapó
  MGF: { lat: -23.4205, lon: -51.9331 }, // Maringá Centro
  NVT: { lat: -26.9906, lon: -48.6348 }, // Balneário Camboriú
  JOI: { lat: -26.3045, lon: -48.8487 }, // Joinville Centro
  MAO: { lat: -3.1303, lon: -60.0231 }, // Teatro Amazonas / Manaus
  BEL: { lat: -1.452, lon: -48.5034 }, // Estação das Docas Belém
};

interface OsmElement {
  id: number;
  lat?: number;
  lon?: number;
  tags?: {
    name?: string;
    amenity?: string;
    shop?: string;
    tourism?: string;
    cuisine?: string;
    'addr:suburb'?: string;
    'addr:street'?: string;
    opening_hours?: string;
  };
}

// Pontos reais de GPS curados (Restaurantes, Bares, Lojas/Feirinhas, Turismo e Hotéis)
const CURATED_MAP_PINS: Record<
  string,
  Array<Omit<MapPoiPin, 'id' | 'mapsUrl'>>
> = {
  MCZ: [
    { name: 'Janga Restaurante', category: 'restaurant', lat: -9.6652, lon: -35.6998, subtitle: 'Frutos do mar · Ponta Verde', priceHint: '~R$ 135/pessoa' },
    { name: 'Bodega do Sertão', category: 'restaurant', lat: -9.6542, lon: -35.7021, subtitle: 'Regional nordestina · Jatiúca', priceHint: '~R$ 78/pessoa' },
    { name: 'Imperador dos Camarões', category: 'restaurant', lat: -9.6708, lon: -35.7142, subtitle: 'Chiclete de camarão · Pajuçara', priceHint: '~R$ 95/pessoa' },
    { name: 'Lopana Beach Bar', category: 'bar', lat: -9.6634, lon: -35.6989, subtitle: 'Beach club & música ao vivo · Ponta Verde', priceHint: '~R$ 95/pessoa' },
    { name: 'Kanoa Beach Bar', category: 'bar', lat: -9.6611, lon: -35.6996, subtitle: 'Drinks & pôr do sol na areia', priceHint: '~R$ 85/pessoa' },
    { name: 'Maikai Choparia & Show', category: 'bar', lat: -9.6515, lon: -35.7042, subtitle: 'Chope gelado & shows · Jatiúca', priceHint: '~R$ 90/pessoa' },
    { name: 'Feirinha de Artesanato da Pajuçara', category: 'shop', lat: -9.6716, lon: -35.7156, subtitle: 'Lojas de artesanato, rendas filé e lembranças', priceHint: 'Entrada gratuita' },
    { name: 'Pavilhão do Artesanato', category: 'shop', lat: -9.6701, lon: -35.7131, subtitle: 'Mais de 100 lojas locais à beira-mar', priceHint: 'Aberto até 22h' },
    { name: 'Parque Shopping Maceió', category: 'shop', lat: -9.6228, lon: -35.6981, subtitle: 'Lojas, moda praia e gastronomia', priceHint: 'Cruz das Almas' },
    { name: 'Piscinas Naturais de Pajuçara', category: 'tourism', lat: -9.6795, lon: -35.7068, subtitle: 'Passeio de jangada nos corais', priceHint: '~R$ 75/pessoa' },
    { name: 'Marco dos Corais', category: 'tourism', lat: -9.6675, lon: -35.7016, subtitle: 'Melhor pôr do sol urbano de Maceió', priceHint: 'Gratuito' },
    { name: 'Acqua Suítes Maceió', category: 'hotel', lat: -9.6712, lon: -35.7165, subtitle: 'Hotel 4★ frente mar Pajuçara', priceHint: '~R$ 340/noite' },
    { name: 'Jatiúca Hotel & Resort', category: 'hotel', lat: -9.6493, lon: -35.7002, subtitle: 'Resort 5★ pé na areia · Jatiúca', priceHint: '~R$ 590/noite' },
  ],
  GIG: [
    { name: 'Aprazível', category: 'restaurant', lat: -22.9248, lon: -43.1869, subtitle: 'Brasileira autoral · Santa Teresa', priceHint: '~R$ 185/pessoa' },
    { name: 'Zazá Bistrô', category: 'restaurant', lat: -22.9854, lon: -43.2043, subtitle: 'Contemporânea · Ipanema', priceHint: '~R$ 160/pessoa' },
    { name: 'Braseiro da Gávea', category: 'restaurant', lat: -22.9746, lon: -43.2266, subtitle: 'Picanha na brasa · Gávea', priceHint: '~R$ 98/pessoa' },
    { name: 'Mureta da Urca (Bar Urca)', category: 'bar', lat: -22.9478, lon: -43.1636, subtitle: 'Clássico pôr do sol na baía', priceHint: '~R$ 65/pessoa' },
    { name: 'Jobi / Baixo Leblon', category: 'bar', lat: -22.9844, lon: -43.2233, subtitle: 'Boteco carioca tradicional · Leblon', priceHint: '~R$ 85/pessoa' },
    { name: 'Rooftop Isabel Lounge', category: 'bar', lat: -22.9636, lon: -43.1731, subtitle: 'Rooftop 360° em Copacabana', priceHint: '~R$ 135/pessoa' },
    { name: 'Rua Visconde de Pirajá & Feira Hippie', category: 'shop', lat: -22.9838, lon: -43.2038, subtitle: 'Lojas cariocas, Farm, Havaianas & artesanato', priceHint: 'Ipanema' },
    { name: 'Shopping Leblon', category: 'shop', lat: -22.9822, lon: -43.2173, subtitle: 'Lojas premium e vista do Cristo', priceHint: 'Leblon' },
    { name: 'Cristo Redentor (Corcovado)', category: 'tourism', lat: -22.9519, lon: -43.2105, subtitle: 'Maravilha do Mundo · Trem do Corcovado', priceHint: '~R$ 128' },
    { name: 'Pão de Açúcar (Bondinho)', category: 'tourism', lat: -22.9492, lon: -43.1545, subtitle: 'Teleférico panorâmico na Urca', priceHint: '~R$ 185' },
    { name: 'Pedra do Arpoador', category: 'tourism', lat: -22.9892, lon: -43.1924, subtitle: 'Pôr do sol icônico entre Ipanema e Copacabana', priceHint: 'Gratuito' },
    { name: 'Arena Ipanema Hotel', category: 'hotel', lat: -22.9869, lon: -43.1945, subtitle: 'Hotel 4★ a 1 quadra do Arpoador', priceHint: '~R$ 470/noite' },
  ],
  REC: [
    { name: 'Chica Pitanga', category: 'restaurant', lat: -8.1211, lon: -34.9001, subtitle: 'Regional pernambucana · Boa Viagem', priceHint: '~R$ 85/pessoa' },
    { name: 'Oficina do Sabor', category: 'restaurant', lat: -8.0155, lon: -34.8505, subtitle: 'Alta gastronomia · Olinda', priceHint: '~R$ 145/pessoa' },
    { name: 'Bode do Nô', category: 'restaurant', lat: -8.1332, lon: -34.9041, subtitle: 'Nordestina tradicional · Boa Viagem', priceHint: '~R$ 80/pessoa' },
    { name: 'Armazéns do Porto (Marco Zero)', category: 'bar', lat: -8.0628, lon: -34.8712, subtitle: 'Bares & choperias à beira do cais', priceHint: '~R$ 80/pessoa' },
    { name: 'Seu Tito Boteco', category: 'bar', lat: -8.1175, lon: -34.8975, subtitle: 'Chope gelado e petiscos · Boa Viagem', priceHint: '~R$ 75/pessoa' },
    { name: 'Shopping Recife', category: 'shop', lat: -8.1187, lon: -34.9046, subtitle: 'Mais de 450 lojas e gastronomia', priceHint: 'Boa Viagem' },
    { name: 'Casa da Cultura (Lojas de Artesanato)', category: 'shop', lat: -8.0672, lon: -34.8832, subtitle: 'Artesanato pernambucano em prédio histórico', priceHint: 'Centro' },
    { name: 'Marco Zero & Recife Antigo', category: 'tourism', lat: -8.0631, lon: -34.8711, subtitle: 'Paço do Frevo e Parque das Esculturas', priceHint: 'Gratuito' },
    { name: 'Alto da Sé (Olinda)', category: 'tourism', lat: -8.0144, lon: -34.8495, subtitle: 'Vista panorâmica & tapioca artesanal', priceHint: 'Gratuito' },
    { name: 'Bugan Recife Boa Viagem', category: 'hotel', lat: -8.1292, lon: -34.8998, subtitle: 'Hotel 4★ moderno em Boa Viagem', priceHint: '~R$ 335/noite' },
  ],
  SSA: [
    { name: 'Casa de Tereza', category: 'restaurant', lat: -13.0124, lon: -38.4904, subtitle: 'Moqueca autoral · Rio Vermelho', priceHint: '~R$ 155/pessoa' },
    { name: 'Acarajé da Dinha', category: 'restaurant', lat: -13.0132, lon: -38.4918, subtitle: 'Ícone baiano · Largo de Santana', priceHint: '~R$ 35/pessoa' },
    { name: 'Cuco Bistrô', category: 'restaurant', lat: -12.9729, lon: -38.5091, subtitle: 'Contemporânea · Pelourinho', priceHint: '~R$ 95/pessoa' },
    { name: 'Bar Cruz do Pascoal', category: 'bar', lat: -12.9669, lon: -38.5057, subtitle: 'Boteco histórico · Santo Antônio', priceHint: '~R$ 65/pessoa' },
    { name: 'Blue Praia Bar', category: 'bar', lat: -13.0144, lon: -38.4876, subtitle: 'Beach club · Praia do Buracão', priceHint: '~R$ 130/pessoa' },
    { name: 'Mercado Modelo', category: 'shop', lat: -12.9729, lon: -38.5137, subtitle: '260+ lojas de artesanato e lembranças baianas', priceHint: 'Comércio' },
    { name: 'Shopping Barra', category: 'shop', lat: -13.0059, lon: -38.5245, subtitle: 'Lojas, moda e serviços perto da orla', priceHint: 'Barra' },
    { name: 'Farol da Barra', category: 'tourism', lat: -13.0103, lon: -38.5329, subtitle: 'Museu Náutico e pôr do sol icônico', priceHint: 'Gratuito na orla' },
    { name: 'Pelourinho & Elevador Lacerda', category: 'tourism', lat: -12.9742, lon: -38.5132, subtitle: 'Patrimônio histórico da UNESCO', priceHint: 'Centro Histórico' },
    { name: 'Fera Palace Hotel', category: 'hotel', lat: -12.9756, lon: -38.5135, subtitle: 'Design 5★ com rooftop na Baía', priceHint: '~R$ 680/noite' },
  ],
  FLN: [
    { name: 'Ostradamus', category: 'restaurant', lat: -27.7176, lon: -48.5637, subtitle: 'Ostras frescas no trapiche · Ribeirão da Ilha', priceHint: '~R$ 165/pessoa' },
    { name: 'Marisqueira Sintra', category: 'restaurant', lat: -27.5082, lon: -48.5179, subtitle: 'Frutos do mar · Santo Antônio de Lisboa', priceHint: '~R$ 115/pessoa' },
    { name: 'Books & Beers', category: 'bar', lat: -27.6019, lon: -48.4631, subtitle: 'Chopes artesanais · Lagoa da Conceição', priceHint: '~R$ 80/pessoa' },
    { name: 'Acqua Plage', category: 'bar', lat: -27.4377, lon: -48.4978, subtitle: 'Beach club pé na areia · Jurerê', priceHint: '~R$ 145/pessoa' },
    { name: 'Jurerê Open Shopping', category: 'shop', lat: -27.4391, lon: -48.4991, subtitle: 'Lojas a céu aberto, cafés e boutiques', priceHint: 'Jurerê' },
    { name: 'Mercado Público de Floripa', category: 'shop', lat: -27.5974, lon: -48.5535, subtitle: 'Boxes locais, rendas de bilro e bares', priceHint: 'Centro' },
    { name: 'Ilha do Campeche', category: 'tourism', lat: -27.6967, lon: -48.4659, subtitle: 'Águas cristalinas estilo Caribe', priceHint: '~R$ 210 travessia' },
    { name: 'Dunas da Joaquina', category: 'tourism', lat: -27.6289, lon: -48.4508, subtitle: 'Sandboard e praia de surfe', priceHint: 'Gratuito' },
    { name: 'Majestic Palace Hotel', category: 'hotel', lat: -27.5844, lon: -48.5498, subtitle: 'Hotel 5★ na Beira-Mar Norte', priceHint: '~R$ 410/noite' },
  ],
  POA: [
    { name: 'Chateau de La Fondue', category: 'restaurant', lat: -29.3765, lon: -50.8758, subtitle: 'Sequência de fondue · Gramado', priceHint: '~R$ 155/pessoa' },
    { name: 'Galeto Mamma Mia', category: 'restaurant', lat: -29.3728, lon: -50.8692, subtitle: 'Italiana colonial · Gramado', priceHint: '~R$ 110/pessoa' },
    { name: 'Cervejaria Rasen Platz', category: 'bar', lat: -29.3788, lon: -50.8736, subtitle: 'Chopes alemães · Rua Coberta', priceHint: '~R$ 90/pessoa' },
    { name: 'White Fly Pub', category: 'bar', lat: -29.3797, lon: -50.8744, subtitle: 'Pub com lareira e música · Gramado', priceHint: '~R$ 85/pessoa' },
    { name: 'Rua Coberta & Av. Borges de Medeiros', category: 'shop', lat: -29.3786, lon: -50.8738, subtitle: 'Lojas de chocolates artesanais, malhas e couros', priceHint: 'Centro Gramado' },
    { name: 'Lojas Lugano & Prawer Chocolates', category: 'shop', lat: -29.3762, lon: -50.8712, subtitle: 'Fábricas e boutiques de chocolate da Serra', priceHint: 'Gramado' },
    { name: 'Lago Negro', category: 'tourism', lat: -29.3887, lon: -50.8772, subtitle: 'Pedalinho entre pinheiros e hortênsias', priceHint: 'Entrada gratuita' },
    { name: 'Catedral de Pedra (Canela)', category: 'tourism', lat: -29.3646, lon: -50.8117, subtitle: 'Show de luzes noturno em Canela', priceHint: 'Gratuito' },
    { name: 'Laghetto Stilo Borges', category: 'hotel', lat: -29.3774, lon: -50.8749, subtitle: 'Hotel 4★ ao lado da Rua Coberta', priceHint: '~R$ 390/noite' },
  ],
};

function humanizeCuisine(raw?: string): string {
  if (!raw) return 'Culinária local';
  const map: Record<string, string> = {
    brazilian: 'Brasileira',
    regional: 'Regional',
    seafood: 'Frutos do mar',
    italian: 'Italiana',
    pizza: 'Pizzaria',
    japanese: 'Japonesa',
    burger: 'Hamburgueria',
    steak_house: 'Churrascaria / Grill',
    barbecue: 'Churrascaria',
    mexican: 'Mexicana',
    french: 'Francesa',
  };
  const first = raw.split(';')[0].trim().toLowerCase();
  return map[first] || first.charAt(0).toUpperCase() + first.slice(1);
}

async function fetchOpenStreetMapLiveVenues(params: {
  destinationCode: string;
  city: string;
  state: string;
  fallbackLat: number;
  fallbackLon: number;
}): Promise<{
  restaurants: RestaurantSpot[];
  bars: BarSpot[];
  osmPins: MapPoiPin[];
  totalLive: number;
}> {
  const center = TOURIST_CORE_COORDS[params.destinationCode] || {
    lat: params.fallbackLat,
    lon: params.fallbackLon,
  };

  const query = `[out:json][timeout:2];(node["amenity"="restaurant"]["name"](around:2800,${center.lat},${center.lon});node["amenity"~"bar|pub"]["name"](around:2800,${center.lat},${center.lon});node["shop"~"mall|craft|gift|clothes|department_store"]["name"](around:2800,${center.lat},${center.lon});node["tourism"~"attraction|viewpoint|museum"]["name"](around:3500,${center.lat},${center.lon});node["tourism"~"hotel|hostel|guest_house"]["name"](around:3000,${center.lat},${center.lon}););out 32;`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2200);

  try {
    const resp = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'ViaIA-Travel-Brazil/1.0',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });

    if (!resp.ok) return { restaurants: [], bars: [], osmPins: [], totalLive: 0 };
    const data = (await resp.json()) as { elements?: OsmElement[] };
    const els = data.elements || [];

    const restaurants: RestaurantSpot[] = [];
    const bars: BarSpot[] = [];
    const osmPins: MapPoiPin[] = [];

    for (const el of els) {
      const name = el.tags?.name?.trim();
      if (!name || name.length < 3) continue;
      const neighborhood =
        el.tags?.['addr:suburb'] || el.tags?.['addr:street'] || `Região turística · ${params.city}`;
      const mapsUrl = googleMapsSearchUrl(name, params.city, params.state);

      if (el.tags?.amenity === 'restaurant' && restaurants.length < 3) {
        const cuisine = humanizeCuisine(el.tags?.cuisine);
        restaurants.push({
          id: `osm-rest-${el.id}`,
          name,
          cuisine,
          neighborhood,
          priceTier: '$$',
          avgSpendPerPerson: 75,
          highlight: el.tags?.opening_hours
            ? `Encontrado ao vivo via OpenStreetMap · Horário: ${el.tags.opening_hours}`
            : `Restaurante real verificado na região de ${neighborhood}.`,
          isLiveOsm: true,
          mapsUrl,
        });
        if (typeof el.lat === 'number' && typeof el.lon === 'number') {
          osmPins.push({
            id: `pin-osm-rest-${el.id}`,
            name,
            category: 'restaurant',
            lat: el.lat,
            lon: el.lon,
            subtitle: `${cuisine} · ${neighborhood}`,
            priceHint: '~R$ 75/pessoa',
            mapsUrl,
            isLiveOsm: true,
          });
        }
      } else if ((el.tags?.amenity === 'bar' || el.tags?.amenity === 'pub') && bars.length < 3) {
        bars.push({
          id: `osm-bar-${el.id}`,
          name,
          style: el.tags?.amenity === 'pub' ? 'Pub & Cervejas Artesanais' : 'Bar & Petiscos Locais',
          neighborhood,
          avgSpendPerPerson: 65,
          highlight: el.tags?.opening_hours
            ? `Bar ativo na região · Horário: ${el.tags.opening_hours}`
            : `Ótima parada noturna localizada em ${neighborhood}.`,
          isLiveOsm: true,
          mapsUrl,
        });
        if (typeof el.lat === 'number' && typeof el.lon === 'number') {
          osmPins.push({
            id: `pin-osm-bar-${el.id}`,
            name,
            category: 'bar',
            lat: el.lat,
            lon: el.lon,
            subtitle: `Bar / Pub · ${neighborhood}`,
            priceHint: '~R$ 65/pessoa',
            mapsUrl,
            isLiveOsm: true,
          });
        }
      } else if (el.tags?.shop && typeof el.lat === 'number' && typeof el.lon === 'number' && osmPins.filter((p) => p.category === 'shop').length < 3) {
        osmPins.push({
          id: `pin-osm-shop-${el.id}`,
          name,
          category: 'shop',
          lat: el.lat,
          lon: el.lon,
          subtitle: `Loja / Compras · ${neighborhood}`,
          mapsUrl,
          isLiveOsm: true,
        });
      } else if (el.tags?.tourism && ['hotel', 'hostel', 'guest_house'].includes(el.tags.tourism) && typeof el.lat === 'number' && typeof el.lon === 'number' && osmPins.filter((p) => p.category === 'hotel').length < 3) {
        osmPins.push({
          id: `pin-osm-hotel-${el.id}`,
          name,
          category: 'hotel',
          lat: el.lat,
          lon: el.lon,
          subtitle: `Hospedagem real · ${neighborhood}`,
          mapsUrl,
          isLiveOsm: true,
        });
      } else if (el.tags?.tourism && typeof el.lat === 'number' && typeof el.lon === 'number' && osmPins.filter((p) => p.category === 'tourism').length < 3) {
        osmPins.push({
          id: `pin-osm-tour-${el.id}`,
          name,
          category: 'tourism',
          lat: el.lat,
          lon: el.lon,
          subtitle: `Ponto turístico · ${neighborhood}`,
          mapsUrl,
          isLiveOsm: true,
        });
      }
    }

    return {
      restaurants,
      bars,
      osmPins,
      totalLive: osmPins.length || restaurants.length + bars.length,
    };
  } catch {
    return { restaurants: [], bars: [], osmPins: [], totalLive: 0 };
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// 2B. FOTOS REAIS AO VIVO (WIKIPEDIA + WIKIMEDIA COMMONS — 100% GRÁTIS, 74 CIDADES)
// ============================================================================

async function fetchLiveCityPhotos(city: string, state: string): Promise<DestinationPhoto[]> {
  const photos: DestinationPhoto[] = [];
  const seenUrls = new Set<string>();

  const wikiSlug = encodeURIComponent(city.replace(/\s+/g, '_'));
  const headers = { 'User-Agent': 'ViaIA-Brasil/1.0 (https://via.ia-brasil.workers.dev)' };

  const [summaryResp, commonsResp] = await Promise.all([
    fetch(`https://pt.wikipedia.org/api/rest_v1/page/summary/${wikiSlug}`, {
      headers,
      signal: AbortSignal.timeout(2200),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetch(
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
        `${city} ${state} Brasil`
      )}&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=900&format=json`,
      { headers, signal: AbortSignal.timeout(2200) }
    )
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  const summary = summaryResp as {
    title?: string;
    description?: string;
    thumbnail?: { source?: string };
    originalimage?: { source?: string; width?: number };
  } | null;

  if (summary?.thumbnail?.source) {
    const hiRes = summary.thumbnail.source.replace(/\/\d+px-/, '/960px-');
    if (!/\.(svg|png)$/i.test(hiRes)) {
      seenUrls.add(hiRes);
      photos.push({
        url: hiRes,
        title: `${city}, ${state}`,
        subtitle: summary.description || `Vista panorâmica de ${city}`,
        credit: 'Wikimedia Commons',
      });
    }
  }

  const pagesObj = (
    commonsResp as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
          }
        >;
      };
    } | null
  )?.query?.pages;

  if (pagesObj) {
    for (const page of Object.values(pagesObj)) {
      if (photos.length >= 3) break;
      const info = page.imageinfo?.[0];
      const imgUrl = info?.thumburl || info?.url;
      const mime = info?.mime || '';
      const rawTitle = (page.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');
      if (!imgUrl || !mime.startsWith('image/jpeg')) continue;
      if (/bandeira|brasao|brasão|flag|coat|map|mapa|locator|localiza/i.test(rawTitle)) continue;
      if (seenUrls.has(imgUrl)) continue;
      seenUrls.add(imgUrl);
      photos.push({
        url: imgUrl,
        title: `${city}, ${state}`,
        subtitle: rawTitle.slice(0, 58),
        credit: 'Wikimedia Commons',
      });
    }
  }

  return photos;
}

// ============================================================================
// 2C. PHOTON OSM RÁPIDO (<400ms, ZERO CHAVE) — RESTAURANTES, BARES, LOJAS, TURISMO
// ============================================================================

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchPhotonLiveVenues(params: {
  destinationCode: string;
  city: string;
  state: string;
  fallbackLat: number;
  fallbackLon: number;
}): Promise<{
  restaurants: RestaurantSpot[];
  bars: BarSpot[];
  pins: MapPoiPin[];
}> {
  const center = TOURIST_CORE_COORDS[params.destinationCode] || {
    lat: params.fallbackLat,
    lon: params.fallbackLon,
  };

  const queries: Array<{ q: string; category: MapPoiPin['category']; limit: number }> = [
    { q: `restaurante ${params.city}`, category: 'restaurant', limit: 5 },
    { q: `bar ${params.city}`, category: 'bar', limit: 4 },
    { q: `shopping ${params.city}`, category: 'shop', limit: 3 },
    { q: `parque teatro museu ${params.city}`, category: 'tourism', limit: 4 },
    { q: `hotel ${params.city}`, category: 'hotel', limit: 4 },
  ];

  const responses = await Promise.all(
    queries.map((item) =>
      fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(item.q)}&lat=${center.lat}&lon=${center.lon}&limit=${item.limit}`,
        {
          headers: { 'User-Agent': 'ViaIA-Brasil/1.0' },
          signal: AbortSignal.timeout(2200),
        }
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((data) => ({ category: item.category, data }))
    )
  );

  const restaurants: RestaurantSpot[] = [];
  const bars: BarSpot[] = [];
  const pins: MapPoiPin[] = [];
  const seen = new Set<string>();

  for (const batch of responses) {
    const features = (
      batch.data as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            name?: string;
            street?: string;
            district?: string;
            city?: string;
            osm_id?: number;
          };
        }>;
      } | null
    )?.features;

    if (!Array.isArray(features)) continue;

    for (const feat of features) {
      const name = feat.properties?.name?.trim();
      const coords = feat.geometry?.coordinates;
      if (!name || name.length < 3 || !coords) continue;
      const [lon, lat] = coords;
      if (typeof lat !== 'number' || typeof lon !== 'number') continue;
      if (haversineKm(center.lat, center.lon, lat, lon) > 22) continue;

      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const neighborhood =
        feat.properties?.district || feat.properties?.street || `Região central · ${params.city}`;
      const mapsUrl = googleMapsSearchUrl(name, params.city, params.state);
      const idSuffix = feat.properties?.osm_id || Math.round(Math.abs(lat * 10000));

      if (batch.category === 'restaurant' && restaurants.length < 4) {
        restaurants.push({
          id: `photon-rest-${idSuffix}`,
          name,
          cuisine: 'Gastronomia local',
          neighborhood,
          priceTier: '$$',
          avgSpendPerPerson: 75,
          highlight: `Restaurante real em ${neighborhood} (${params.city}).`,
          isLiveOsm: true,
          mapsUrl,
        });
      } else if (batch.category === 'bar' && bars.length < 3) {
        bars.push({
          id: `photon-bar-${idSuffix}`,
          name,
          style: 'Bar & Drinks',
          neighborhood,
          avgSpendPerPerson: 65,
          highlight: `Bar real localizado em ${neighborhood} (${params.city}).`,
          isLiveOsm: true,
          mapsUrl,
        });
      }

      pins.push({
        id: `pin-photon-${batch.category}-${idSuffix}`,
        name,
        category: batch.category,
        lat,
        lon,
        subtitle: neighborhood,
        mapsUrl,
        isLiveOsm: true,
      });
    }
  }

  return { restaurants, bars, pins };
}

// ============================================================================
// 2D. GOOGLE HOTELS LIVE (ZERO CHAVE DE API) — DIÁRIAS REAIS EM BRL
// ============================================================================

async function fetchGoogleHotelsDirectLive(params: {
  city: string;
  state: string;
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  adults: number;
  fallbackLink: string;
}): Promise<HotelOption[]> {
  const url = `https://www.google.com/travel/search?q=${encodeURIComponent(
    `Hoteis em ${params.city} ${params.state}`
  )}&hl=pt-BR&gl=br&curr=BRL&checkin=${params.checkInIso}&checkout=${params.checkOutIso}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept-Language': 'pt-BR,pt;q=0.9',
        Cookie:
          'SOCS=CAESHAgBEhJnd3NfMjAyNDAxMDEtMF9SQzEaAnB0IAEaBgiA_LyaBg; CONSENT=YES+cb.20240101-01-p0.pt-BR+FX+111',
      },
      signal: controller.signal,
    });
    if (!resp.ok) return [];
    const html = await resp.text();

    const matches = [
      ...html.matchAll(/aria-label="Preços a partir de R\$\s*([\d.]+),\s*([^"]{3,95})"/gi),
    ];
    const hotels: HotelOption[] = [];
    const seen = new Set<string>();

    for (const m of matches) {
      const priceStr = (m[1] || '').replace(/\./g, '');
      const pricePerNight = Number(priceStr);
      const rawName = (m[2] || '')
        .replace(/&amp;/g, '&')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .trim();

      if (!Number.isFinite(pricePerNight) || pricePerNight < 60 || pricePerNight > 15000) continue;
      if (!rawName || seen.has(rawName.toLowerCase())) continue;
      seen.add(rawName.toLowerCase());

      const specificBookingUrl = `https://www.booking.com/searchresults.pt-br.html?ss=${encodeURIComponent(
        `${rawName} ${params.city} ${params.state}`
      )}&checkin=${params.checkInIso}&checkout=${params.checkOutIso}&group_adults=${params.adults}&no_rooms=1&selected_currency=BRL`;

      hotels.push({
        id: `gh-live-${hotels.length}-${pricePerNight}`,
        name: rawName,
        neighborhood: `${params.city}, ${params.state}`,
        category: pricePerNight >= 500 ? 'Hotel Conforto' : pricePerNight >= 240 ? 'Hotel 3–4★' : 'Econômico',
        rating: 4.5,
        reviewsCount: 350,
        pricePerNight,
        totalStayPrice: pricePerNight * params.nights,
        nights: params.nights,
        amenities: ['Tarifa ao vivo em R$', 'Wi-Fi', 'Reserva online'],
        isLivePrice: true,
        sourceLabel: 'Google Hotels · Tempo Real',
        bookingUrl: specificBookingUrl || params.fallbackLink,
      });

      if (hotels.length >= 12) break;
    }

    // Priorizar hotéis/pousadas/resorts nomeados sobre anúncios genéricos de apartamento
    const namedHotelRegex =
      /\b(hotel|pousada|resort|ibis|novotel|mercure|quality|blue tree|tropical|express|plaza|inn|su[ií]te|palace|taj|marriott|hilton|radisson|bourbon|slavier|intercity|nobile|transamerica|comfort|sleep|wyndham|villa|flat)\b/i;

    hotels.sort((a, b) => {
      const aNamed = namedHotelRegex.test(a.name) ? 0 : 1;
      const bNamed = namedHotelRegex.test(b.name) ? 0 : 1;
      if (aNamed !== bNamed) return aNamed - bNamed;
      return a.pricePerNight - b.pricePerNight;
    });

    return hotels.slice(0, 4);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchGeminiGoogleSearchLiveHotels(params: {
  apiKey: string;
  model: string;
  city: string;
  state: string;
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  adults: number;
}): Promise<HotelOption[]> {
  try {
    const prompt = `Pesquise no Google Search (Google Hotels, Booking.com, Decolar, Hoteis.com) 3 hotéis reais bem avaliados em ${params.city}, ${params.state} (Brasil) com valores reais atuais de diária em BRL (R$) para ${params.checkInIso} a ${params.checkOutIso} (${params.adults} adulto(s)).
Retorne APENAS um array JSON válido (sem markdown):
[
  {
    "name": "Nome real do hotel",
    "neighborhood": "Bairro real",
    "category": "Hotel 4★",
    "rating": 4.6,
    "pricePerNight": 290,
    "amenities": ["Café da manhã", "Wi-Fi", "Piscina"]
  }
]`;

    const resp = await generateGeminiContent({
      apiKey: params.apiKey,
      model: params.model || 'gemini-2.5-flash',
      contents: prompt,
      temperature: 0.1,
      maxOutputTokens: 700,
      useGoogleSearch: true,
    });

    const rawText = (resp.text || '').trim();
    const startIdx = rawText.indexOf('[');
    const endIdx = rawText.lastIndexOf(']');
    if (startIdx === -1 || endIdx <= startIdx) return [];

    const items = JSON.parse(rawText.slice(startIdx, endIdx + 1)) as Array<{
      name?: string;
      neighborhood?: string;
      category?: string;
      rating?: number;
      pricePerNight?: number;
      amenities?: string[];
    }>;

    if (!Array.isArray(items)) return [];

    const out: HotelOption[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const night = Math.round(Number(it.pricePerNight));
      if (!it.name || !Number.isFinite(night) || night < 60 || night > 12000) continue;

      const specificBookingUrl = `https://www.booking.com/searchresults.pt-br.html?ss=${encodeURIComponent(
        `${it.name} ${params.city} ${params.state}`
      )}&checkin=${params.checkInIso}&checkout=${params.checkOutIso}&group_adults=${params.adults}&no_rooms=1&selected_currency=BRL`;

      out.push({
        id: `gs-hotel-${i}-${night}`,
        name: it.name.trim(),
        neighborhood: it.neighborhood || `${params.city}, ${params.state}`,
        category: it.category || 'Hotel verificado',
        rating: Number((Number(it.rating) || 4.5).toFixed(1)),
        reviewsCount: 400,
        pricePerNight: night,
        totalStayPrice: night * params.nights,
        nights: params.nights,
        amenities: (it.amenities && it.amenities.length > 0
          ? it.amenities
          : ['Wi-Fi', 'Reserva online', 'Bem localizado']
        ).slice(0, 3),
        isLivePrice: true,
        sourceLabel: 'Busca Ao Vivo · BRL',
        bookingUrl: specificBookingUrl,
      });
    }
    return out.slice(0, 4);
  } catch {
    return [];
  }
}

// ============================================================================
// 3. HOSPEDAGEM BRASIL & OFERTAS DE TURISMO (Links Reais em BRL)
// ============================================================================

export function buildHotelBookingLinks(params: {
  city: string;
  state: string;
  checkInIso: string;
  checkOutIso: string;
  adults: number;
}): HotelBookingLinks {
  const { city, state, checkInIso, checkOutIso, adults } = params;
  const pax = Math.max(1, Math.min(6, adults || 2));
  const queryCity = `${city}, ${state}, Brasil`;
  const slugCity = city
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-');

  return {
    bookingUrl: `https://www.booking.com/searchresults.pt-br.html?ss=${encodeURIComponent(
      queryCity
    )}&checkin=${checkInIso}&checkout=${checkOutIso}&group_adults=${pax}&no_rooms=1&selected_currency=BRL`,
    googleHotelsUrl: `https://www.google.com/travel/hotels?q=${encodeURIComponent(
      `Hotéis em ${city} ${state}`
    )}&hl=pt-BR&curr=BRL`,
    airbnbUrl: `https://www.airbnb.com.br/s/${encodeURIComponent(
      `${slugCity}--${state}--Brasil`
    )}/homes?checkin=${checkInIso}&checkout=${checkOutIso}&adults=${pax}`,
    hoteisComUrl: `https://www.hoteis.com/Hotel-Search?destination=${encodeURIComponent(
      queryCity
    )}&startDate=${checkInIso}&endDate=${checkOutIso}&adults=${pax}`,
  };
}

export function buildDestinationDealsLinks(city: string, state: string): DestinationDealsLinks {
  return {
    civitatisUrl: `https://www.civitatis.com/br/buscar/?q=${encodeURIComponent(city)}`,
    getYourGuideUrl: `https://www.getyourguide.com.br/s/?q=${encodeURIComponent(`${city} Brasil`)}&currency=BRL`,
    tripadvisorRestaurantsUrl: `https://www.tripadvisor.com.br/Search?q=${encodeURIComponent(
      `Melhores restaurantes ${city} ${state}`
    )}`,
    googleMapsBarsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `Melhores bares e rooftops ${city} ${state}`
    )}`,
  };
}

interface SerpHotelProperty {
  name?: string;
  neighborhood?: string;
  hotel_class?: string;
  overall_rating?: number;
  reviews?: number;
  rate_per_night?: { extracted_lowest?: number };
  total_rate?: { extracted_lowest?: number };
  amenities?: string[];
  link?: string;
}

async function fetchSerpApiGoogleHotels(params: {
  apiKey: string;
  city: string;
  state: string;
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  adults: number;
  fallbackLink: string;
}): Promise<HotelOption[]> {
  const url = new URL('https://serpapi.com/search.json');
  url.searchParams.set('engine', 'google_hotels');
  url.searchParams.set('q', `Hotéis em ${params.city} ${params.state}`);
  url.searchParams.set('check_in_date', params.checkInIso);
  url.searchParams.set('check_out_date', params.checkOutIso);
  url.searchParams.set('adults', String(params.adults));
  url.searchParams.set('currency', 'BRL');
  url.searchParams.set('gl', 'br');
  url.searchParams.set('hl', 'pt-br');
  url.searchParams.set('api_key', params.apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3600);

  try {
    const resp = await fetch(url.toString(), { signal: controller.signal });
    if (!resp.ok) return [];
    const data = (await resp.json()) as { properties?: SerpHotelProperty[] };
    const props = (data.properties || []).filter((p) => p.name && p.rate_per_night?.extracted_lowest);

    return props.slice(0, 3).map((p, idx) => {
      const perNight = Math.round(p.rate_per_night?.extracted_lowest || 320);
      const total = Math.round(p.total_rate?.extracted_lowest || perNight * params.nights);
      return {
        id: `live-hotel-${idx}`,
        name: p.name || `Hotel em ${params.city}`,
        neighborhood: p.neighborhood || 'Região turística',
        category: p.hotel_class || 'Hotel verificado',
        rating: Number((p.overall_rating || 4.5).toFixed(1)),
        reviewsCount: p.reviews || 420,
        pricePerNight: perNight,
        totalStayPrice: total,
        nights: params.nights,
        amenities: (p.amenities || ['Wi-Fi grátis', 'Café da manhã', 'Ar-condicionado']).slice(0, 3),
        isLivePrice: true,
        sourceLabel: 'Google Hotels Live',
        bookingUrl: p.link || params.fallbackLink,
      };
    });
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================================
// 4. CURADORIA PREMIUM POR DESTINO (Hotéis, Restaurantes, Bares, Passeios,
//    Ofertas com Valores, Roteiro com Custo/Dia e Segurança)
// ============================================================================

interface CuratedDestinationGuide {
  hotels: Array<{
    name: string;
    neighborhood: string;
    category: string;
    rating: number;
    reviewsCount: number;
    pricePerNight: number;
    amenities: string[];
  }>;
  attractions: Array<{ name: string; tip: string }>;
  restaurants: Omit<RestaurantSpot, 'id' | 'mapsUrl'>[];
  bars: Omit<BarSpot, 'id' | 'mapsUrl'>[];
  tours: Omit<TourExperience, 'id' | 'bookingUrl'>[];
  budgetDefaults: TripBudgetDefaults;
  safety: SafetyGuide;
  itineraryBase: ItineraryDayPlan[];
}

const CURATED_GUIDES: Record<string, CuratedDestinationGuide> = {
  MCZ: {
    hotels: [
      { name: 'Jatiúca Hotel & Resort', neighborhood: 'Jatiúca · Beira-Mar', category: 'Resort 5★', rating: 4.7, reviewsCount: 2840, pricePerNight: 590, amenities: ['Pé na areia', 'Café da manhã incluso', 'Piscina tropical'] },
      { name: 'Acqua Suítes Maceió', neighborhood: 'Pajuçara', category: 'Hotel 4★', rating: 4.6, reviewsCount: 3120, pricePerNight: 340, amenities: ['Frente mar Pajuçara', 'Café da manhã', 'Piscina'] },
      { name: 'Ibis Maceió Pajuçara', neighborhood: 'Pajuçara', category: 'Econômico 3★', rating: 4.5, reviewsCount: 4150, pricePerNight: 245, amenities: ['Melhor custo-benefício', 'A 100m da orla', 'Wi-Fi rápido'] },
    ],
    attractions: [
      { name: 'Piscinas Naturais de Pajuçara', tip: 'Vá na maré baixa (confira a tábua de marés) de jangada logo cedo.' },
      { name: 'Praia do Gunga & Mirante', tip: 'Passeio de 1 dia com falésias coloridas e buggy pelo coqueiral.' },
      { name: 'Orla de Ponta Verde & Marco dos Corais', tip: 'Melhor pôr do sol urbano de Maceió com estrutura completa.' },
      { name: 'Praia do Francês & São Miguel dos Milagres', tip: 'Águas mornas e tranquilas a 40–90 min da capital.' },
    ],
    restaurants: [
      { name: 'Janga Restaurante', cuisine: 'Frutos do mar contemporâneo', neighborhood: 'Ponta Verde', priceTier: '$$$', avgSpendPerPerson: 135, highlight: 'Peixe na crosta de castanha e vista impecável.', dealNote: 'Menu executivo no almoço ~R$ 79' },
      { name: 'Bodega do Sertão', cuisine: 'Regional nordestina', neighborhood: 'Jatiúca', priceTier: '$$', avgSpendPerPerson: 78, highlight: 'Buffet premiado de carne de sol, macaxeira e tapiocas.', dealNote: 'Excelente custo-benefício por quilo' },
      { name: 'Imperador dos Camarões', cuisine: 'Culinária alagoana', neighborhood: 'Pajuçara', priceTier: '$$', avgSpendPerPerson: 95, highlight: 'Famoso chiclete de camarão na beira da praia.', dealNote: 'Prato serve bem 2 a 3 pessoas' },
    ],
    bars: [
      { name: 'Lopana Beach Bar', style: 'Beach Club · Música ao vivo', neighborhood: 'Ponta Verde', avgSpendPerPerson: 95, highlight: 'Ícone da orla de Maceió com drinks tropicais, petiscos e DJ no pôr do sol.', happyHourNote: 'Chegue até 16h para mesa de frente pro mar' },
      { name: 'Kanoa Beach Bar', style: 'Quiosque Premium · Pôr do sol', neighborhood: 'Ponta Verde', avgSpendPerPerson: 85, highlight: 'Clima descontraído com chope trincando e frutos do mar na areia.', happyHourNote: 'Double caipirinha em dias selecionados' },
      { name: 'Maikai Choparia & Show Bar', style: 'Bar · Shows & Petiscos', neighborhood: 'Jatiúca', avgSpendPerPerson: 90, highlight: 'Noite animada com forró, sertanejo e chope gelado.' },
    ],
    tours: [
      { name: 'Jangada às Piscinas Naturais de Pajuçara', duration: '2h30', pricePerPerson: 75, originalPricePerPerson: 90, discountBadge: 'Melhor preço local', category: 'Praia & Barco', highlight: 'Inclui travessia oficial de jangada nos corais com parada para mergulho.', providerLabel: 'Civitatis / Orla', includedByDefault: true },
      { name: 'Excursão Praia do Gunga + Mirante + Barra', duration: 'Dia inteiro (8h)', pricePerPerson: 115, originalPricePerPerson: 145, discountBadge: '-20% online', category: 'Passeio', highlight: 'Transporte ida e volta do hotel + parada no mirante das falésias.', providerLabel: 'Civitatis Brasil', includedByDefault: true },
      { name: 'Bate-volta São Miguel dos Milagres (Praia do Toque)', duration: 'Dia inteiro (9h)', pricePerPerson: 149, originalPricePerPerson: 180, discountBadge: 'Cancelamento grátis', category: 'Praia & Barco', highlight: 'Um dos mares mais cristalinos do Brasil com day-use opcional.', providerLabel: 'GetYourGuide' },
      { name: 'Passeio de Buggy nas Falésias do Gunga', duration: '1h30', pricePerPerson: 95, category: 'Aventura', highlight: 'Roteiro pelas falésias coloridas e mirante panorâmico (valor por pessoa em buggy compartilhado).', providerLabel: 'Agência local' },
    ],
    budgetDefaults: { localTransportPerDay: 45, foodEconomicPerDay: 95, foodBalancedPerDay: 165, foodPremiumPerDay: 280 },
    safety: {
      level: 'Tranquilo',
      summary: 'A orla turística (Pajuçara, Ponta Verde e Jatiúca) é muito bem policiada, iluminada e agradável para caminhar inclusive à noite.',
      safeNeighborhoods: ['Ponta Verde', 'Pajuçara', 'Jatiúca'],
      practicalTips: [
        'Prefira hospedar-se na faixa entre Pajuçara, Ponta Verde e Jatiúca para fazer quase tudo a pé.',
        'Use aplicativos de transporte (Uber/99) ao visitar o Centro Histórico ou Jaraguá à noite.',
        'Combine o valor da jangada e passeios diretamente nas associações oficiais na orla.',
      ],
      emergencyNote: 'Emergências: 190 (PM) · 192 (SAMU) · Delegacia do Turista na orla de Pajuçara.',
    },
    itineraryBase: [
      { day: 1, title: 'Orla de Ponta Verde & Lopana Sunset', morning: 'Chegada, check-in e caminhada pela orla de Ponta Verde.', afternoon: 'Banho de mar nas piscinas rasas da Ponta Verde e drinks no Lopana Beach Bar.', evening: 'Jantar no Imperador dos Camarões e feirinha de artesanato de Pajuçara.', estimatedDayCostPerPerson: 195 },
      { day: 2, title: 'Piscinas Naturais de Pajuçara & Janga', morning: 'Passeio de jangada às piscinas naturais na maré baixa com snorkel.', afternoon: 'Almoço regional na Bodega do Sertão e descanso em Jatiúca.', evening: 'Pôr do sol no Marco dos Corais e jantar no Janga.', estimatedDayCostPerPerson: 260 },
      { day: 3, title: 'Praia do Gunga & Falésias', morning: 'Saída cedo rumo ao Mirante do Gunga e praia das falésias.', afternoon: 'Passeio de buggy pelas falésias e banho de lagoa + mar.', evening: 'Retorno à orla para tapioca artesanal e chope no Kanoa.', estimatedDayCostPerPerson: 275 },
      { day: 4, title: 'Litoral Norte: São Miguel dos Milagres', morning: 'Bate-volta às piscinas cristalinas de São Miguel dos Milagres.', afternoon: 'Almoço à beira-mar com peixe fresco e água de coco.', evening: 'Noite animada com música ao vivo no Maikai ou Ponta Verde.', estimatedDayCostPerPerson: 290 },
      { day: 5, title: 'Praia do Francês & Pontal da Barra', morning: 'Manhã na Praia do Francês (lado da barreira de corais).', afternoon: 'Compras de rendas filé no Pontal da Barra com pôr do sol na Lagoa Mundaú.', evening: 'Jantar de despedida na orla de Jatiúca.', estimatedDayCostPerPerson: 185 },
    ],
  },
  REC: {
    hotels: [
      { name: 'Hotel Atlante Plaza', neighborhood: 'Boa Viagem · Beira-Mar', category: 'Hotel 5★', rating: 4.6, reviewsCount: 3420, pricePerNight: 480, amenities: ['Piscina no rooftop', 'Frente mar', 'Café completo'] },
      { name: 'Bugan Recife Boa Viagem', neighborhood: 'Boa Viagem', category: 'Hotel 4★', rating: 4.6, reviewsCount: 2150, pricePerNight: 335, amenities: ['Design moderno', 'Café da manhã', 'Perto do aeroporto'] },
      { name: 'Ibis Recife Boa Viagem', neighborhood: 'Pina / Boa Viagem', category: 'Econômico 3★', rating: 4.4, reviewsCount: 3980, pricePerNight: 230, amenities: ['Ótimo custo-benefício', 'Frente ao mar', 'Wi-Fi grátis'] },
    ],
    attractions: [
      { name: 'Recife Antigo & Marco Zero', tip: 'Visite o Parque das Esculturas de Brennand de barquinho e o Paço do Frevo.' },
      { name: 'Centro Histórico de Olinda', tip: 'Suba até o Alto da Sé no fim de tarde para vista panorâmica + tapioca.' },
      { name: 'Porto de Galinhas (a 1h)', tip: 'Reserve 1 dia inteiro para as piscinas naturais e Praia de Muro Alto.' },
      { name: 'Instituto Ricardo Brennand', tip: 'Castelo-museu impressionante eleito um dos melhores da América do Sul.' },
    ],
    restaurants: [
      { name: 'Chica Pitanga', cuisine: 'Regional & contemporânea', neighborhood: 'Boa Viagem', priceTier: '$$', avgSpendPerPerson: 85, highlight: 'Buffet impecável de pratos pernambucanos.', dealNote: 'Almoço completo muito bem avaliado' },
      { name: 'Oficina do Sabor', cuisine: 'Alta gastronomia pernambucana', neighborhood: 'Olinda', priceTier: '$$$', avgSpendPerPerson: 145, highlight: 'Famoso jerimum recheado com vista das ladeiras de Olinda.' },
      { name: 'Bode do Nô', cuisine: 'Nordestina tradicional', neighborhood: 'Boa Viagem', priceTier: '$$', avgSpendPerPerson: 80, highlight: 'Clássico recifense para carne de sol e buchada.', dealNote: 'Porções generosas para dividir' },
    ],
    bars: [
      { name: 'Seu Tito Boteco', style: 'Boteco Gourmet · Chope gelado', neighborhood: 'Boa Viagem', avgSpendPerPerson: 75, highlight: 'Petiscos nordestinos criativos e ambiente super animado.', happyHourNote: 'Happy hour das 17h às 20h' },
      { name: 'Armazéns do Porto (Marco Zero)', style: 'Bares à beira do cais', neighborhood: 'Recife Antigo', avgSpendPerPerson: 80, highlight: 'Vários bares e choperias de frente para o mar e Parque das Esculturas.' },
      { name: 'Bar do Neno & Lula', style: 'Boteco clássico recifense', neighborhood: 'Parnamirim', avgSpendPerPerson: 70, highlight: 'Tradição local com caldinho de feijão e cerveja estupidamente gelada.' },
    ],
    tours: [
      { name: 'Excursão Porto de Galinhas + Piscinas Naturais', duration: 'Dia inteiro (9h)', pricePerPerson: 129, originalPricePerPerson: 160, discountBadge: '-19% online', category: 'Praia & Barco', highlight: 'Traslado ida e volta + dia livre na vila e praias de águas mornas.', providerLabel: 'Civitatis Brasil', includedByDefault: true },
      { name: 'Tour Recife Antigo + Olinda Histórica', duration: '5h', pricePerPerson: 98, originalPricePerPerson: 120, discountBadge: 'Mais reservado', category: 'Cultura', highlight: 'Guia credenciado pelo Marco Zero, Rua do Bom Jesus e Alto da Sé.', providerLabel: 'Civitatis Brasil', includedByDefault: true },
      { name: 'Praia dos Carneiros com Catamarã', duration: 'Dia inteiro (9h)', pricePerPerson: 159, originalPricePerPerson: 195, discountBadge: '-18% oferta', category: 'Praia & Barco', highlight: 'Igrejinha de São Benedito, bancos de areia e banho de argila.', providerLabel: 'GetYourGuide' },
    ],
    budgetDefaults: { localTransportPerDay: 50, foodEconomicPerDay: 95, foodBalancedPerDay: 165, foodPremiumPerDay: 275 },
    safety: {
      level: 'Atenção moderada',
      summary: 'Boa Viagem e o roteiro turístico de Recife Antigo/Olinda são movimentados de dia; à noite, use Uber/99 para deslocamentos e atenção às placas de banho na Praia de Boa Viagem.',
      safeNeighborhoods: ['Boa Viagem', 'Pina (orla)', 'Porto de Galinhas (vila)'],
      practicalTips: [
        'Na Praia de Boa Viagem, entre na água apenas nas piscinas naturais da maré baixa e respeite rigorosamente a sinalização sobre tubarões.',
        'Evite caminhar com celular à mostra nas ruas vazias do Centro fora do circuito movimentado do Marco Zero.',
        'Para Olinda e Porto de Galinhas, vá com app de corrida ou transfer cadastrado.',
      ],
      emergencyNote: 'Emergências: 190 (PM) · 192 (SAMU) · Delegacia do Turista no Aeroporto do Recife.',
    },
    itineraryBase: [
      { day: 1, title: 'Boa Viagem & Recife Antigo', morning: 'Chegada, check-in em Boa Viagem e passeio pela orla.', afternoon: 'Recife Antigo: Marco Zero, Rua do Bom Jesus e Paço do Frevo.', evening: 'Chope e jantar nos Armazéns do Porto com vista iluminada.', estimatedDayCostPerPerson: 195 },
      { day: 2, title: 'Olinda Histórica & Cultura', morning: 'Ladeiras de Olinda, Mosteiro de São Bento e ateliês locais.', afternoon: 'Almoço na Oficina do Sabor e pôr do sol no Alto da Sé.', evening: 'Petiscos e drinks no Seu Tito Boteco em Boa Viagem.', estimatedDayCostPerPerson: 280 },
      { day: 3, title: 'Porto de Galinhas & Muro Alto', morning: 'Saída cedo para Porto de Galinhas e jangada às piscinas naturais.', afternoon: 'Praia de Muro Alto (águas calmas tipo piscina) e centrinho.', evening: 'Retorno a Recife e descanso.', estimatedDayCostPerPerson: 265 },
      { day: 4, title: 'Instituto Brennand & Praia dos Carneiros', morning: 'Visita ao Instituto Ricardo Brennand (ou bate-volta à Praia dos Carneiros).', afternoon: 'Almoço regional no Chica Pitanga e tempo livre.', evening: 'Jantar de despedida no Bode do Nô.', estimatedDayCostPerPerson: 245 },
    ],
  },
  SSA: {
    hotels: [
      { name: 'Fera Palace Hotel', neighborhood: 'Centro Histórico · Comércio', category: 'Design 5★', rating: 4.8, reviewsCount: 1920, pricePerNight: 680, amenities: ['Rooftop vista Baía de Todos-os-Santos', 'Art Déco', 'Café premiado'] },
      { name: 'Wish Hotel da Bahia', neighborhood: 'Campo Grande', category: 'Hotel 5★', rating: 4.6, reviewsCount: 4100, pricePerNight: 360, amenities: ['Piscina ampla', 'Spa', 'Café da manhã excelente'] },
      { name: 'Rede Andrade Barra', neighborhood: 'Barra', category: 'Hotel 3★', rating: 4.3, reviewsCount: 3800, pricePerNight: 215, amenities: ['Ao lado do Farol da Barra', 'Ótimo preço', 'Café incluso'] },
    ],
    attractions: [
      { name: 'Farol da Barra & Porto da Barra', tip: 'Um dos pores do sol mais bonitos do Brasil; vá cedo para pegar areia tranquila.' },
      { name: 'Pelourinho & Elevador Lacerda', tip: 'Visite pela manhã/início da tarde com guia credenciado e prove o sorvete da Ribeira.' },
      { name: 'Santo Antônio Além do Carmo', tip: 'Bairro boêmio charmosíssimo, cafés autorais e vista da Baía.' },
      { name: 'Praia do Forte (Litoral Norte)', tip: 'Projeto Tamar e piscinas naturais a cerca de 1h15 de Salvador.' },
    ],
    restaurants: [
      { name: 'Casa de Tereza', cuisine: 'Baiana autoral', neighborhood: 'Rio Vermelho', priceTier: '$$$', avgSpendPerPerson: 155, highlight: 'Moqueca inesquecível em casarão cheio de arte.' },
      { name: 'Acarajé da Dinha', cuisine: 'Comida de rua icônica', neighborhood: 'Rio Vermelho', priceTier: '$', avgSpendPerPerson: 35, highlight: 'Parada obrigatória no Largo de Santana ao entardecer.', dealNote: 'Acarajé completo ~R$ 22' },
      { name: 'Cuco Bistrô', cuisine: 'Contemporânea baiana', neighborhood: 'Pelourinho', priceTier: '$$', avgSpendPerPerson: 95, highlight: 'Pratos criativos no coração do Centro Histórico.' },
    ],
    bars: [
      { name: 'Bar Cruz do Pascoal', style: 'Boteco Histórico · Vista da Baía', neighborhood: 'Santo Antônio Além do Carmo', avgSpendPerPerson: 65, highlight: 'Clássico desde 1952 com varanda voltada para a Baía de Todos-os-Santos.', happyHourNote: 'Melhor pôr do sol do bairro' },
      { name: 'Blue Praia Bar', style: 'Beach Club Sofisticado', neighborhood: 'Rio Vermelho', avgSpendPerPerson: 130, highlight: 'Drinks autorais e música lounge de frente para a Praia do Buracão.' },
      { name: 'Boteco do França', style: 'Boteco Carioca-Baiano', neighborhood: 'Rio Vermelho', avgSpendPerPerson: 75, highlight: 'Cerveja gelada, lambreta e música no bairro mais boêmio de Salvador.' },
    ],
    tours: [
      { name: 'Passeio de Escuna Ilha dos Frades + Itaparica', duration: 'Dia inteiro (8h)', pricePerPerson: 110, originalPricePerPerson: 140, discountBadge: '-21% online', category: 'Praia & Barco', highlight: 'Navegação pela Baía de Todos-os-Santos com águas mornas e paradas para banho.', providerLabel: 'Civitatis Brasil', includedByDefault: true },
      { name: 'Walking Tour Histórico pelo Pelourinho', duration: '3h30', pricePerPerson: 85, originalPricePerPerson: 105, discountBadge: 'Guia credenciado', category: 'Cultura', highlight: 'História, igrejas barrocas, Elevador Lacerda e degustação local com segurança.', providerLabel: 'Civitatis Brasil', includedByDefault: true },
      { name: 'Bate-volta Praia do Forte & Projeto Tamar', duration: 'Dia inteiro (8h)', pricePerPerson: 135, originalPricePerPerson: 165, discountBadge: '-18% oferta', category: 'Passeio', highlight: 'Vila charmosa, tartarugas marinhas e piscinas naturais.', providerLabel: 'GetYourGuide' },
    ],
    budgetDefaults: { localTransportPerDay: 55, foodEconomicPerDay: 90, foodBalancedPerDay: 165, foodPremiumPerDay: 285 },
    safety: {
      level: 'Atenção redobrada em áreas centrais',
      summary: 'Barra, Rio Vermelho e Santo Antônio Além do Carmo são excelentes bases turísticas. No Pelourinho e praias cheias, mantenha postura atenta como em toda grande metrópole.',
      safeNeighborhoods: ['Barra', 'Rio Vermelho', 'Ondina', 'Santo Antônio Além do Carmo'],
      practicalTips: [
        'Use Uber/99 para ir e voltar do Pelourinho e Rio Vermelho, evitando ruas desertas fora do eixo turístico.',
        'Recuse educadamente "fitinhas" ou pinturas corporais gratuitas caso não queira pagar contribuição depois.',
        'Leve apenas o essencial para a praia (evite joias chamativas e deixe passaporte/documentos no cofre do hotel).',
      ],
      emergencyNote: 'Emergências: 190 (PM) · 192 (SAMU) · DELTUR (Delegacia do Turista no Pelourinho).',
    },
    itineraryBase: [
      { day: 1, title: 'Barra, Farol & Noite no Rio Vermelho', morning: 'Chegada e banho de mar na Praia do Porto da Barra.', afternoon: 'Museu Náutico no Farol da Barra e pôr do sol no gramado.', evening: 'Acarajé da Dinha e drinks no Boteco do França.', estimatedDayCostPerPerson: 190 },
      { day: 2, title: 'Pelourinho & Santo Antônio Além do Carmo', morning: 'Tour guiado: Elevador Lacerda, Igreja de São Francisco e Pelourinho.', afternoon: 'Almoço no Cuco Bistrô e pôr do sol no Bar Cruz do Pascoal.', evening: 'Jantar especial na Casa de Tereza.', estimatedDayCostPerPerson: 310 },
      { day: 3, title: 'Ilha dos Frades ou Praia do Forte', morning: 'Escuna pela Baía de Todos-os-Santos ou bate-volta à Praia do Forte.', afternoon: 'Mergulho nas águas calmas e frutos do mar na ilha.', evening: 'Noite leve com vista para o mar em Ondina/Barra.', estimatedDayCostPerPerson: 245 },
      { day: 4, title: 'Mercado Modelo, Ribeira & Blue Praia', morning: 'Igreja do Bonfim e sorvete artesanal na Sorveteria da Ribeira.', afternoon: 'Compras no Mercado Modelo e fim de tarde no Blue Praia Bar.', evening: 'Despedida com música baiana no Rio Vermelho.', estimatedDayCostPerPerson: 235 },
    ],
  },
  GIG: {
    hotels: [
      { name: 'Miramar by Windsor Copacabana', neighborhood: 'Copacabana · Posto 6', category: 'Hotel 5★', rating: 4.8, reviewsCount: 5120, pricePerNight: 690, amenities: ['Piscina infinita na cobertura', 'Serviço de praia', 'Frente mar'] },
      { name: 'Arena Ipanema Hotel', neighborhood: 'Ipanema · Arpoador', category: 'Hotel 4★', rating: 4.6, reviewsCount: 3650, pricePerNight: 470, amenities: ['A 1 quadra do Arpoador', 'Rooftop com piscina', 'Café excelente'] },
      { name: 'Ibis Styles Botafogo', neighborhood: 'Botafogo', category: 'Econômico 3★', rating: 4.5, reviewsCount: 2890, pricePerNight: 270, amenities: ['Ao lado do metrô', 'Bairro gastronômico', 'Ótimo custo-benefício'] },
    ],
    attractions: [
      { name: 'Cristo Redentor & Paineiras', tip: 'Compre o trem do Corcovado antecipado para o primeiro horário (8h) e pegue céu limpo.' },
      { name: 'Pão de Açúcar (Bondinho)', tip: 'Suba por volta das 16h para ver o Rio de dia e o pôr do sol dourado.' },
      { name: 'Praia de Ipanema & Pedra do Arpoador', tip: 'Aplaudir o pôr do sol no Arpoador é ritual carioca imperdível.' },
      { name: 'Jardim Botânico & Parque Lage', tip: 'Manhã fresca em meio à Mata Atlântica com café da manhã no palacete.' },
    ],
    restaurants: [
      { name: 'Aprazível', cuisine: 'Brasileira autoral', neighborhood: 'Santa Teresa', priceTier: '$$$', avgSpendPerPerson: 185, highlight: 'Mesas entre árvores com vista espetacular da Baía de Guanabara.' },
      { name: 'Zazá Bistrô', cuisine: 'Contemporânea & tropical', neighborhood: 'Ipanema', priceTier: '$$$', avgSpendPerPerson: 160, highlight: 'Ambiente acolhedor a poucos passos da praia.' },
      { name: 'Braseiro da Gávea', cuisine: 'Clássico carioca', neighborhood: 'Gávea', priceTier: '$$', avgSpendPerPerson: 98, highlight: 'Picanha na brasa com farofa de ovo e chope gelado.', dealNote: 'Prato executivo super farto' },
    ],
    bars: [
      { name: 'Mureta da Urca (Bar Urca)', style: 'Bar Clássico · Pôr do sol na baía', neighborhood: 'Urca', avgSpendPerPerson: 65, highlight: 'Empadinha de camarão e cerveja gelada olhando o Cristo Redentor.', happyHourNote: 'Melhor custo-benefício do Rio' },
      { name: 'Rooftop Isabel Lounge (Hilton)', style: 'Rooftop Panorâmico', neighborhood: 'Copacabana', avgSpendPerPerson: 135, highlight: 'Vista 360° da Praia de Copacabana e Pão de Açúcar com coquetéis autorais.' },
      { name: 'Jobi / Baixo Leblon', style: 'Boteco Icônico Carioca', neighborhood: 'Leblon', avgSpendPerPerson: 85, highlight: 'Chope tirado com perfeição, bolinho de bacalhau e clima legítimo da Zona Sul.' },
    ],
    tours: [
      { name: 'Ingresso Trem do Corcovado + Cristo Redentor', duration: '3h', pricePerPerson: 128, category: 'Cultura', highlight: 'Subida cênica pela Floresta da Tijuca com horário marcado sem fila.', providerLabel: 'Oficial / Civitatis', includedByDefault: true },
      { name: 'Bondinho do Pão de Açúcar (Parque Bondinho)', duration: '3h', pricePerPerson: 185, originalPricePerPerson: 199, discountBadge: 'Compra online s/ fila', category: 'Passeio', highlight: 'Teleférico até o Morro da Urca e Pão de Açúcar com vista 360°.', providerLabel: 'GetYourGuide', includedByDefault: true },
      { name: 'Passeio de Barco ao Pôr do Sol na Baía de Guanabara', duration: '2h30', pricePerPerson: 139, originalPricePerPerson: 170, discountBadge: '-18% oferta', category: 'Praia & Barco', highlight: 'Open bar de caipirinha/espumante navegando sob o Pão de Açúcar.', providerLabel: 'Civitatis Brasil' },
    ],
    budgetDefaults: { localTransportPerDay: 65, foodEconomicPerDay: 115, foodBalancedPerDay: 195, foodPremiumPerDay: 340 },
    safety: {
      level: 'Atenção redobrada em áreas centrais',
      summary: 'A Zona Sul (Ipanema, Leblon, Copacabana, Botafogo e Urca) tem forte policiamento turístico e metrô eficiente. Atenção básica com celular na orla e transporte por app à noite.',
      safeNeighborhoods: ['Ipanema', 'Leblon', 'Botafogo', 'Urca', 'Copacabana (Postos 5 e 6)'],
      practicalTips: [
        'Prefira hospedar-se na Zona Sul perto de estações de metrô.',
        'Na praia, leve pouco dinheiro/cartão e não deixe pertences sem supervisão ao entrar no mar.',
        'Evite digitar no celular andando distraído perto de meios-fios e pontos de ônibus; use Uber/99 à noite.',
      ],
      emergencyNote: 'Emergências: 190 (PM) · 192 (SAMU) · DEAT (Delegacia Especial de Apoio ao Turismo no Leblon).',
    },
    itineraryBase: [
      { day: 1, title: 'Ipanema, Pão de Açúcar & Mureta da Urca', morning: 'Chegada e caminhada pela orla de Ipanema/Leblon.', afternoon: 'Subida no Bondinho do Pão de Açúcar para o pôr do sol.', evening: 'Empadinha e chope na Mureta da Urca.', estimatedDayCostPerPerson: 365 },
      { day: 2, title: 'Cristo Redentor, Jardim Botânico & Baixo Leblon', morning: 'Trem do Corcovado bem cedo rumo ao Cristo Redentor.', afternoon: 'Parque Lage, Jardim Botânico e volta pela Lagoa.', evening: 'Picanha no Braseiro da Gávea + chope no Jobi.', estimatedDayCostPerPerson: 340 },
      { day: 3, title: 'Santa Teresa, Museu do Amanhã & Arpoador', morning: 'Escadaria Selarón, Santa Teresa e almoço no Aprazível.', afternoon: 'Museu do Amanhã e Boulevard Olímpico.', evening: 'Pôr do sol na Pedra do Arpoador e jantar no Zazá Bistrô.', estimatedDayCostPerPerson: 330 },
      { day: 4, title: 'Forte de Copacabana & Despedida', morning: 'Café da manhã na Confeitaria Colombo no Forte de Copacabana.', afternoon: 'Último mergulho e compras em Ipanema.', evening: 'Retorno ao aeroporto com folga de trânsito.', estimatedDayCostPerPerson: 210 },
    ],
  },
  FLN: {
    hotels: [
      { name: 'IL Campanario Villaggio Resort', neighborhood: 'Jurerê Internacional', category: 'Resort 5★', rating: 4.8, reviewsCount: 3200, pricePerNight: 620, amenities: ['Piscinas aquecidas', 'A poucos metros da praia', 'Estrutura familiar'] },
      { name: 'Majestic Palace Hotel', neighborhood: 'Beira-Mar Norte', category: 'Hotel 5★', rating: 4.7, reviewsCount: 4400, pricePerNight: 410, amenities: ['Vista da baía', 'Localização estratégica', 'Café completo'] },
      { name: 'Pousada Hi Adventure / Lagoa', neighborhood: 'Lagoa da Conceição', category: 'Pousada Charmosa', rating: 4.7, reviewsCount: 980, pricePerNight: 265, amenities: ['Clima jovem e natural', 'Perto da Praia Mole', 'Café caseiro'] },
    ],
    attractions: [
      { name: 'Ilha do Campeche', tip: 'Reserve a travessia com antecedência (limite diário de visitantes); águas estilo Caribe!' },
      { name: 'Lagoa da Conceição & Praia Mole', tip: 'Visual deslumbrante do Mirante da Lagoa + dunas da Joaquina.' },
      { name: 'Santo Antônio de Lisboa', tip: 'Vila açoriana histórica com ostras frescas e pôr do sol de cinema.' },
      { name: 'Jurerê & Praia Brava', tip: 'Águas calmas no Norte da ilha com beach clubs e ótima estrutura.' },
    ],
    restaurants: [
      { name: 'Ostradamus', cuisine: 'Frutos do mar & ostras', neighborhood: 'Ribeirão da Ilha', priceTier: '$$$', avgSpendPerPerson: 165, highlight: 'Referência nacional em ostras frescas sobre o trapiche.' },
      { name: 'Marisqueira Sintra', cuisine: 'Açoriana & frutos do mar', neighborhood: 'Santo Antônio de Lisboa', priceTier: '$$', avgSpendPerPerson: 115, highlight: 'Bacalhau e sequência de camarão à beira-mar.' },
      { name: 'Artusi Ristorante', cuisine: 'Italiana contemporânea', neighborhood: 'Centro / Beira-Mar', priceTier: '$$$', avgSpendPerPerson: 150, highlight: 'Massas artesanais e excelente carta de vinhos.' },
    ],
    bars: [
      { name: 'Books & Beers', style: 'Pub & Cervejas Artesanais', neighborhood: 'Lagoa da Conceição', avgSpendPerPerson: 80, highlight: 'Dezenas de chopes artesanais catarinenses à beira da Lagoa.', happyHourNote: 'Pints promocionais até 19h30' },
      { name: 'Acqua Plage', style: 'Beach Club · Jurerê', neighborhood: 'Jurerê Internacional', avgSpendPerPerson: 145, highlight: 'Clima mediterrâneo pé na areia com drinks e música.' },
      { name: 'Botequim Guanabara', style: 'Boteco Descontraído', neighborhood: 'Centro / Beira-Mar', avgSpendPerPerson: 70, highlight: 'Música ao vivo, petiscos e chope gelado.' },
    ],
    tours: [
      { name: 'Travessia de Barco para a Ilha do Campeche', duration: '5h', pricePerPerson: 210, originalPricePerPerson: 240, discountBadge: 'Vagas limitadas', category: 'Praia & Barco', highlight: 'Águas verde-esmeralda com preservação ambiental (Caribe Catarinense).', providerLabel: 'Civitatis / Associações', includedByDefault: true },
      { name: 'Tour Volta à Ilha Completo (Norte, Leste e Sul)', duration: 'Dia inteiro (8h)', pricePerPerson: 145, originalPricePerPerson: 175, discountBadge: '-17% online', category: 'Passeio', highlight: 'Mirante da Lagoa, Joaquina, Jurerê e Santo Antônio de Lisboa em 1 dia.', providerLabel: 'Civitatis Brasil', includedByDefault: true },
      { name: 'Sandboard nas Dunas da Joaquina', duration: '1h30', pricePerPerson: 45, category: 'Aventura', highlight: 'Aluguel de prancha nas dunas clássicas de Floripa.', providerLabel: 'Local' },
    ],
    budgetDefaults: { localTransportPerDay: 70, foodEconomicPerDay: 105, foodBalancedPerDay: 185, foodPremiumPerDay: 310 },
    safety: {
      level: 'Tranquilo',
      summary: 'Florianópolis está entre as capitais mais seguras do Brasil, com bairros praianos tranquilos e excelente qualidade de vida.',
      safeNeighborhoods: ['Lagoa da Conceição', 'Campeche', 'Jurerê Internacional', 'Beira-Mar Norte', 'Santo Antônio de Lisboa'],
      practicalTips: [
        'Na alta temporada (dez–fev), saia cedo para as praias do Norte ou Sul para evitar trânsito nas estradas da ilha.',
        'Alugar carro ou usar apps facilita muito circular entre Leste, Sul e Norte da ilha.',
        'Em trilhas (como Lagoinha do Leste), vá de manhã, leve água e verifique a previsão do tempo.',
      ],
      emergencyNote: 'Emergências: 190 (PM) · 192 (SAMU) · 193 (Bombeiros/Guarda-Vidas).',
    },
    itineraryBase: [
      { day: 1, title: 'Lagoa da Conceição, Joaquina & Books & Beers', morning: 'Chegada, Mirante da Lagoa e dunas da Joaquina.', afternoon: 'Praia Mole e passeio pelo centrinho da Lagoa.', evening: 'Cervejas artesanais no Books & Beers.', estimatedDayCostPerPerson: 210 },
      { day: 2, title: 'Ilha do Campeche & Ostradamus', morning: 'Travessia de barco cedo para a Ilha do Campeche.', afternoon: 'Mergulho nas águas transparentes e retorno ao Campeche.', evening: 'Ostras frescas no Ostradamus (Ribeirão da Ilha).', estimatedDayCostPerPerson: 390 },
      { day: 3, title: 'Jurerê & Pôr do Sol em Santo Antônio', morning: 'Praia de Jurerê Internacional (mar calmo) e Acqua Plage.', afternoon: 'Pôr do sol em Santo Antônio de Lisboa.', evening: 'Jantar na Marisqueira Sintra.', estimatedDayCostPerPerson: 295 },
      { day: 4, title: 'Ponte Hercílio Luz & Mercado Público', morning: 'Caminhada pela Ponte Hercílio Luz e Mercado Público.', afternoon: 'Último café na Beira-Mar Norte.', evening: 'Embarque de volta.', estimatedDayCostPerPerson: 160 },
    ],
  },
  POA: {
    hotels: [
      { name: 'Hotel Casa da Montanha', neighborhood: 'Centro · Gramado', category: 'Boutique 5★', rating: 4.9, reviewsCount: 3890, pricePerNight: 680, amenities: ['Clima alpino', 'Piscina térmica', 'Café da manhã lendário'] },
      { name: 'Laghetto Stilo Borges', neighborhood: 'Centro · Gramado', category: 'Hotel 4★', rating: 4.7, reviewsCount: 4210, pricePerNight: 390, amenities: ['Ao lado da Rua Coberta', 'Piscina aquecida', 'Excelente localização'] },
      { name: 'Ibis Styles Porto Alegre Centro / Canela', neighborhood: 'Centro', category: 'Econômico 3★', rating: 4.5, reviewsCount: 2540, pricePerNight: 235, amenities: ['Ótimo custo-benefício', 'Café completo', 'Fácil acesso à Serra'] },
    ],
    attractions: [
      { name: 'Lago Negro & Rua Coberta (Gramado)', tip: 'Pedalinho entre pinheiros e chocolate quente no fim de tarde.' },
      { name: 'Catedral de Pedra & Cascata do Caracol (Canela)', tip: 'Apenas 15 min de Gramado, com show de luzes noturno na Catedral.' },
      { name: 'Vale dos Vinhedos (Bento Gonçalves)', tip: 'Roteiro de vinícolas e passeio de Maria Fumaça.' },
      { name: 'Orla do Guaíba (Porto Alegre)', tip: 'Pôr do sol incrível no Cais Embarcadero antes ou depois da Serra.' },
    ],
    restaurants: [
      { name: 'Chateau de La Fondue', cuisine: 'Sequência de fondue suíço', neighborhood: 'Gramado', priceTier: '$$$', avgSpendPerPerson: 155, highlight: 'Queijo, carnes na pedra e chocolate artesanal.', dealNote: 'Cupons de 2 por 1 em plataformas locais' },
      { name: 'Galeto Mamma Mia', cuisine: 'Italiana colonial gaúcha', neighborhood: 'Gramado / POA', priceTier: '$$', avgSpendPerPerson: 110, highlight: 'Galeto assado na brasa, polenta frita e massas frescas.' },
      { name: 'Café Colonial Coelho', cuisine: 'Café colonial tradicional', neighborhood: 'Gramado', priceTier: '$$', avgSpendPerPerson: 105, highlight: 'Mesa farta com mais de 80 delícias da Serra Gaúcha.' },
    ],
    bars: [
      { name: 'White Fly Pub & Bar', style: 'Pub Aconchegante · Chope Artesanal', neighborhood: 'Centro · Gramado', avgSpendPerPerson: 85, highlight: 'Cervejas artesanais da Serra, lareira e música ao vivo.' },
      { name: 'Cervejaria Rasen Platz', style: 'Cervejaria Alemã · Rua Coberta', neighborhood: 'Centro · Gramado', avgSpendPerPerson: 90, highlight: 'Chopes premiados estilo alemão e joelho de porco no coração da cidade.' },
      { name: 'Cais Embarcadero (Orla)', style: 'Bares & Pôr do Sol no Guaíba', neighborhood: 'Porto Alegre', avgSpendPerPerson: 80, highlight: 'Espaço revitalizado à beira do lago com bares, drinks e gastronomia.' },
    ],
    tours: [
      { name: 'Tour Uva e Vinho + Trem Maria Fumaça', duration: 'Dia inteiro (10h)', pricePerPerson: 245, originalPricePerPerson: 295, discountBadge: '-17% online', category: 'Gastronomia', highlight: 'Degustação em vinícolas do Vale dos Vinhedos + passeio de trem típico.', providerLabel: 'Civitatis Brasil', includedByDefault: true },
      { name: 'Parque do Caracol + Bondinhos Aéreos (Canela)', duration: '4h', pricePerPerson: 115, originalPricePerPerson: 135, discountBadge: 'Combo parque', category: 'Passeio', highlight: 'Vista frontal da Cascata do Caracol de 131 metros.', providerLabel: 'GetYourGuide', includedByDefault: true },
      { name: 'Skyglass Canela (Plataforma de Vidro)', duration: '2h', pricePerPerson: 130, category: 'Aventura', highlight: 'Plataforma suspensa sobre o Vale da Ferradura.', providerLabel: 'Oficial / Laçador' },
    ],
    budgetDefaults: { localTransportPerDay: 65, foodEconomicPerDay: 110, foodBalancedPerDay: 190, foodPremiumPerDay: 320 },
    safety: {
      level: 'Tranquilo',
      summary: 'Gramado, Canela e a Serra Gaúcha estão entre os destinos turísticos mais seguros e organizados do país, com ruas limpas e caminháveis dia e noite.',
      safeNeighborhoods: ['Centro de Gramado', 'Planalto (Gramado)', 'Centro de Canela', 'Moinhos de Vento (POA)'],
      practicalTips: [
        'Do aeroporto de Porto Alegre (POA) até Gramado são cerca de 2h por estrada cênica — reserve transfer ou alugue carro.',
        'Leve agasalho mesmo fora do inverno: as noites na Serra costumam esfriar.',
        'Em Porto Alegre, prefira ficar em Moinhos de Vento ou Bela Vista e use apps à noite.',
      ],
      emergencyNote: 'Emergências: 190 (Brigada Militar) · 192 (SAMU) · Apoio turístico na Rua Coberta.',
    },
    itineraryBase: [
      { day: 1, title: 'Chegada, Rua Coberta & Fondue', morning: 'Desembarque em POA e subida cênica até Gramado.', afternoon: 'Rua Coberta, Igreja São Pedro e chope na Rasen Platz.', evening: 'Sequência de fondue tradicional.', estimatedDayCostPerPerson: 290 },
      { day: 2, title: 'Lago Negro, Cascata do Caracol & Canela', morning: 'Caminhada no Lago Negro e Mini Mundo.', afternoon: 'Parque do Caracol e Bondinhos Aéreos em Canela.', evening: 'Show de luzes na Catedral de Pedra e Galeto Mamma Mia.', estimatedDayCostPerPerson: 310 },
      { day: 3, title: 'Vale dos Vinhedos & Maria Fumaça', morning: 'Tour pelas vinícolas da Serra com degustação.', afternoon: 'Almoço típico italiano e passeio de Maria Fumaça.', evening: 'Drinks e música no White Fly Pub.', estimatedDayCostPerPerson: 365 },
      { day: 4, title: 'Café Colonial & Cais Embarcadero', morning: 'Café colonial e compras de chocolates artesanais.', afternoon: 'Retorno a Porto Alegre com pôr do sol no Cais Embarcadero.', evening: 'Embarque de retorno.', estimatedDayCostPerPerson: 220 },
    ],
  },
};

function buildGenericGuideForCity(city: string, state: string): CuratedDestinationGuide {
  // ZERO hotéis, restaurantes ou bares inventados com nomes falsos!
  // Para cidades fora do catálogo curado, usa dados reais do OpenStreetMap Overpass + enriquecimento IA + links ao vivo.
  return {
    hotels: [],
    attractions: [
      { name: `Centro Histórico e Cultural de ${city}`, tip: 'Comece pela região central para conhecer a arquitetura e cultura local.' },
      { name: `Principais pontos de ${city} (${state})`, tip: 'Explore os pins ao vivo no mapa acima ou abra a busca no Google Maps.' },
    ],
    restaurants: [],
    bars: [],
    tours: [],
    budgetDefaults: { localTransportPerDay: 50, foodEconomicPerDay: 90, foodBalancedPerDay: 155, foodPremiumPerDay: 260 },
    safety: {
      level: 'Atenção moderada',
      summary: `Os bairros centrais e turísticos de ${city} (${state}) contam com boa infraestrutura. Mantenha os cuidados padrão de viagem urbana.`,
      safeNeighborhoods: [`Região Central / Turística de ${city}`],
      practicalTips: [
        'Use aplicativos de transporte (Uber/99) em deslocamentos noturnos.',
        'Mantenha documentos no cofre do hotel e contrate guias credenciados pelo Cadastur.',
      ],
      emergencyNote: 'Emergências no Brasil: 190 (Polícia Militar) · 192 (SAMU) · 193 (Bombeiros).',
    },
    itineraryBase: [
      { day: 1, title: `Chegada e reconhecimento de ${city}`, morning: 'Check-in e caminhada leve pelos arredores.', afternoon: `Exploração dos principais pontos de ${city} (${state}).`, evening: 'Jantar em restaurante local verificado no mapa.', estimatedDayCostPerPerson: 180 },
      { day: 2, title: 'Cultura, gastronomia e parques', morning: 'Visita a parques, museus ou mirantes da cidade.', afternoon: 'Almoço típico e compras no comércio/artesanato local.', evening: 'Happy hour ou bar recomendado no mapa ao vivo.', estimatedDayCostPerPerson: 210 },
      { day: 3, title: 'Passeio nos arredores e lazer', morning: 'Passeio pelos principais atrativos próximos.', afternoon: 'Tempo livre para cafés e gastronomia regional.', evening: 'Jantar de despedida.', estimatedDayCostPerPerson: 220 },
      { day: 4, title: 'Últimas compras e retorno', morning: 'Café da manhã tranquilo e mercado local.', afternoon: 'Deslocamento ao aeroporto com folga.', evening: 'Voo de volta.', estimatedDayCostPerPerson: 150 },
    ],
  };
}

/**
 * Opcionalmente enriquece o roteiro/restaurantes/segurança via IA para destinos fora
 * do catálogo curado principal (usando Google Gemini se ativo).
 */
async function generateAIEnrichedGuideIfNeeded(
  code: string,
  city: string,
  state: string,
  nights: number
): Promise<Partial<CuratedDestinationGuide> | null> {
  if (CURATED_GUIDES[code]) return null;

  const secrets = loadIntegrationSecrets();
  if (!secrets.geminiApiKey) return null;

  try {
    const daysCount = Math.min(5, Math.max(3, nights));
    const resp = await generateGeminiContent({
      apiKey: secrets.geminiApiKey,
      model: secrets.geminiModel,
      contents: `Crie um guia turístico real, autêntico e seguro para ${city}/${state} (Brasil) para ${daysCount} dias.
Retorne APENAS JSON válido no formato:
{
  "attractions": [{"name": "...", "tip": "..."}],
  "restaurants": [{"name": "Restaurante real", "cuisine": "...", "neighborhood": "...", "priceTier": "$"|"$$"|"$$$", "avgSpendPerPerson": 85, "highlight": "..."}],
  "bars": [{"name": "Bar famoso real", "style": "...", "neighborhood": "...", "avgSpendPerPerson": 75, "highlight": "..."}],
  "safety": {
    "level": "Tranquilo"|"Atenção moderada"|"Atenção redobrada em áreas centrais",
    "summary": "resumo honesto em 1-2 frases",
    "safeNeighborhoods": ["bairro 1", "bairro 2"],
    "practicalTips": ["dica 1", "dica 2", "dica 3"],
    "emergencyNote": "190 (PM) · 192 (SAMU)"
  },
  "itineraryBase": [{"day": 1, "title": "...", "morning": "...", "afternoon": "...", "evening": "...", "estimatedDayCostPerPerson": 210}]
}`,
      temperature: 0.3,
      maxOutputTokens: 1200,
      responseMimeType: 'application/json',
    });

    const raw = (resp.text || '').trim();
    if (!raw) return null;
    return JSON.parse(raw) as Partial<CuratedDestinationGuide>;
  } catch {
    return null;
  }
}

export async function buildDestinationCompleteBundle(params: {
  destinationCode: string;
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  passengers: number;
  bestFlightPerPerson?: number;
}): Promise<DestinationCompleteBundle> {
  const code = (params.destinationCode || 'MCZ').toUpperCase();
  const ap = BRAZILIAN_AIRPORTS[code] || BRAZILIAN_AIRPORTS.MCZ;
  const nights = Math.max(2, Math.min(14, params.nights || 5));
  const passengers = Math.max(1, Math.min(6, params.passengers || 2));

  const cacheKey = `${code}:${params.checkInIso}:${nights}:${passengers}:${params.bestFlightPerPerson || 0}`;
  const cached = BUNDLE_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const hotelLinks = buildHotelBookingLinks({
    city: ap.city,
    state: ap.state,
    checkInIso: params.checkInIso,
    checkOutIso: params.checkOutIso,
    adults: passengers,
  });

  const dealsLinks = buildDestinationDealsLinks(ap.city, ap.state);
  const secrets = loadIntegrationSecrets();

  const hasLocalEditorialPhotos = Boolean(CURATED_GUIDES[ap.code]);

  // Executar em paralelo com timeouts curtos (< 3.6s): Clima Open-Meteo + Photon OSM + Overpass
  // + Google Hotels Live + Fotos Wikipedia (apenas se não houver galeria editorial local) + Guia IA
  const [weather, osmLive, photonLive, serpHotels, directGoogleHotels, livePhotos, aiGuide] =
    await Promise.all([
      fetchLiveBrazilWeather(ap.code),
      fetchOpenStreetMapLiveVenues({
        destinationCode: ap.code,
        city: ap.city,
        state: ap.state,
        fallbackLat: ap.lat,
        fallbackLon: ap.lon,
      }),
      fetchPhotonLiveVenues({
        destinationCode: ap.code,
        city: ap.city,
        state: ap.state,
        fallbackLat: ap.lat,
        fallbackLon: ap.lon,
      }),
      secrets.serpapiApiKey
        ? fetchSerpApiGoogleHotels({
            apiKey: secrets.serpapiApiKey,
            city: ap.city,
            state: ap.state,
            checkInIso: params.checkInIso,
            checkOutIso: params.checkOutIso,
            nights,
            adults: passengers,
            fallbackLink: hotelLinks.bookingUrl,
          })
        : Promise.resolve([]),
      fetchGoogleHotelsDirectLive({
        city: ap.city,
        state: ap.state,
        checkInIso: params.checkInIso,
        checkOutIso: params.checkOutIso,
        nights,
        adults: passengers,
        fallbackLink: hotelLinks.bookingUrl,
      }),
      hasLocalEditorialPhotos ? Promise.resolve([]) : fetchLiveCityPhotos(ap.city, ap.state),
      generateAIEnrichedGuideIfNeeded(ap.code, ap.city, ap.state, nights),
    ]);

  const baseGuide = CURATED_GUIDES[ap.code] || buildGenericGuideForCity(ap.city, ap.state);

  let liveHotels = serpHotels.length > 0 ? serpHotels : directGoogleHotels;
  // Evita +7s sequenciais de fallback Gemini quando já temos hotéis curados com links oficiais ao vivo
  if (liveHotels.length === 0 && !CURATED_GUIDES[ap.code] && secrets.geminiApiKey) {
    liveHotels = await fetchGeminiGoogleSearchLiveHotels({
      apiKey: secrets.geminiApiKey,
      model: secrets.geminiModel,
      city: ap.city,
      state: ap.state,
      checkInIso: params.checkInIso,
      checkOutIso: params.checkOutIso,
      nights,
      adults: passengers,
    });
  }

  const hotels: HotelOption[] =
    liveHotels.length > 0
      ? liveHotels
      : baseGuide.hotels.map((h, idx) => ({
          id: `curated-hotel-${ap.code.toLowerCase()}-${idx}`,
          name: h.name,
          neighborhood: h.neighborhood,
          category: h.category,
          rating: h.rating,
          reviewsCount: h.reviewsCount,
          pricePerNight: h.pricePerNight,
          totalStayPrice: h.pricePerNight * nights,
          nights,
          amenities: h.amenities,
          isLivePrice: false,
          sourceLabel: 'Curadoria + Reserva Ao Vivo',
          bookingUrl: hotelLinks.bookingUrl,
        }));

  // Restaurantes curados + descobertas ao vivo OpenStreetMap/Photon (deduplicados)
  const rawRestaurants =
    aiGuide?.restaurants && aiGuide.restaurants.length > 0
      ? aiGuide.restaurants
      : baseGuide.restaurants;

  const curatedRestaurants: RestaurantSpot[] = rawRestaurants.map((r, idx) => ({
    id: `rest-${ap.code.toLowerCase()}-${idx}`,
    ...r,
    avgSpendPerPerson: r.avgSpendPerPerson || (r.priceTier === '$$$' ? 150 : r.priceTier === '$' ? 45 : 90),
    mapsUrl: googleMapsSearchUrl(r.name, ap.city, ap.state),
  }));

  const seenRestNames = new Set(curatedRestaurants.map((r) => r.name.toLowerCase()));
  const liveRestaurantsPool = [...osmLive.restaurants, ...photonLive.restaurants].filter((r) => {
    const k = r.name.toLowerCase();
    if (seenRestNames.has(k)) return false;
    seenRestNames.add(k);
    return true;
  });
  const mergedRestaurants = [...curatedRestaurants, ...liveRestaurantsPool.slice(0, 4)];

  // Bares curados + descobertas ao vivo OpenStreetMap/Photon (deduplicados)
  const rawBars = aiGuide?.bars && aiGuide.bars.length > 0 ? aiGuide.bars : baseGuide.bars;
  const curatedBars: BarSpot[] = rawBars.map((b, idx) => ({
    id: `bar-${ap.code.toLowerCase()}-${idx}`,
    ...b,
    avgSpendPerPerson: b.avgSpendPerPerson || 80,
    mapsUrl: googleMapsSearchUrl(b.name, ap.city, ap.state),
  }));

  const seenBarNames = new Set(curatedBars.map((b) => b.name.toLowerCase()));
  const liveBarsPool = [...osmLive.bars, ...photonLive.bars].filter((b) => {
    const k = b.name.toLowerCase();
    if (seenBarNames.has(k)) return false;
    seenBarNames.add(k);
    return true;
  });
  const mergedBars = [...curatedBars, ...liveBarsPool.slice(0, 3)];

  // Passeios & Ofertas de Turismo com links reais Civitatis / GetYourGuide
  const tours: TourExperience[] = baseGuide.tours.map((t, idx) => ({
    id: `tour-${ap.code.toLowerCase()}-${idx}`,
    ...t,
    bookingUrl: t.providerLabel.toLowerCase().includes('getyourguide')
      ? dealsLinks.getYourGuideUrl
      : dealsLinks.civitatisUrl,
  }));

  const rawItinerary =
    aiGuide?.itineraryBase && aiGuide.itineraryBase.length > 0
      ? aiGuide.itineraryBase
      : baseGuide.itineraryBase;

  const itinerary: ItineraryDayPlan[] = rawItinerary
    .slice(0, Math.min(nights, rawItinerary.length))
    .map((item) => ({
      ...item,
      estimatedDayCostPerPerson: item.estimatedDayCostPerPerson || 220,
    }));

  // Cálculo do Pacote Completo (Voo + Hotel com melhor custo-benefício)
  const midHotel = hotels[Math.min(1, hotels.length - 1)] || hotels[0];
  const flightPlusHotelEstimate =
    params.bestFlightPerPerson && midHotel
      ? {
          flightPerPerson: params.bestFlightPerPerson,
          hotelTotal: midHotel.totalStayPrice,
          packageTotal: params.bestFlightPerPerson * passengers + midHotel.totalStayPrice,
          packagePerPerson: Math.round(
            params.bestFlightPerPerson + midHotel.totalStayPrice / passengers
          ),
        }
      : undefined;

  const mapCenter = TOURIST_CORE_COORDS[ap.code] || { lat: ap.lat, lon: ap.lon };

  // Montar SOMENTE pins com coordenadas GPS REAIS (curados + Overpass + Photon OSM)
  const curatedPinsRaw = CURATED_MAP_PINS[ap.code] || [];
  const curatedPins: MapPoiPin[] = curatedPinsRaw.map((p, idx) => ({
    id: `pin-curated-${ap.code.toLowerCase()}-${idx}`,
    ...p,
    mapsUrl: googleMapsSearchUrl(p.name, ap.city, ap.state),
  }));

  const seenPinNames = new Set(curatedPins.map((p) => p.name.toLowerCase()));
  const livePinsPool = [...osmLive.osmPins, ...photonLive.pins].filter((p) => {
    const k = p.name.toLowerCase();
    if (seenPinNames.has(k)) return false;
    seenPinNames.add(k);
    return true;
  });
  const mapPins: MapPoiPin[] = [...curatedPins, ...livePinsPool];
  const totalLivePlaces = osmLive.totalLive + photonLive.pins.length;

  const bundle: DestinationCompleteBundle = {
    destinationCode: ap.code,
    city: ap.city,
    state: ap.state,
    checkInIso: params.checkInIso,
    checkOutIso: params.checkOutIso,
    nights,
    passengers,
    photos: livePhotos,
    mapCenter,
    mapPins,
    weather,
    hotels,
    hotelLinks,
    dealsLinks,
    itinerary,
    topAttractions:
      aiGuide?.attractions && aiGuide.attractions.length > 0
        ? aiGuide.attractions
        : baseGuide.attractions,
    restaurants: mergedRestaurants,
    bars: mergedBars,
    tours,
    budgetDefaults: baseGuide.budgetDefaults,
    livePlacesInfo: {
      osmLiveCount: totalLivePlaces,
      sourceLabel:
        totalLivePlaces > 0
          ? `OpenStreetMap Ao Vivo (+${totalLivePlaces} locais reais)`
          : 'Curadoria ViaIA + Portais Ao Vivo',
    },
    safety: aiGuide?.safety?.summary ? aiGuide.safety : baseGuide.safety,
    flightPlusHotelEstimate,
  };

  BUNDLE_CACHE.set(cacheKey, {
    expiresAt: Date.now() + BUNDLE_TTL_MS,
    data: bundle,
  });

  return bundle;
}
