import type { AirlineCode, RealBookingLinks } from '../data/brazilAviation.ts';

export type OriginAirport = string; // IATA code (GRU, CGH, VCP, GIG, BSB, etc.) or 'GRU_CGH'

export type DestinationCode = string; // Any Brazilian airport IATA code

export type DateFlexibility = 'flexible_month' | 'exact_range' | 'any_90_days' | 'weekends';

export type AIProviderId = 'gemini' | 'groq' | 'local_nlu';

export type FlightDataSource = 'live_google_flights' | 'live_aviasales' | 'anac_reference';

export interface TravelCriteria {
  origin: OriginAirport | null;
  destinations: DestinationCode[] | 'ALL' | null;
  period: string | null; // Ex: "Dezembro", "Janeiro", "10/12 a 15/12"
  departureDateIso?: string | null; // YYYY-MM-DD exata informada pelo usuário
  returnDateIso?: string | null;    // YYYY-MM-DD exata informada pelo usuário
  flexibility: DateFlexibility | null;
  minDays: number | null; // 2..21
  maxDays: number | null; // 2..21
  passengers: number | null; // 1..6 adultos
  maxBudgetPerPerson: number | 'REFERENCE' | null;
  directFlightsOnly: boolean;
  preferredAirlines?: AirlineCode[]; // vazio = todas as companhias do Brasil
  travelClass: 'economy';
  tripType: 'roundtrip';
  email: string | null;
  consentGiven: boolean;
}

export interface DestinationWeatherDay {
  dateIso: string;
  weekday: string;
  tempMax: number;
  tempMin: number;
  condition: string;
  icon: 'sun' | 'partly' | 'cloud' | 'rain' | 'storm';
  rainChancePct: number;
}

export interface DestinationWeather {
  city: string;
  temperatureNow: number;
  feelsLike: number;
  humidityPct: number;
  windKmh: number;
  condition: string;
  icon: 'sun' | 'partly' | 'cloud' | 'rain' | 'storm';
  isLive: boolean;
  forecast: DestinationWeatherDay[];
}

export interface HotelBookingLinks {
  bookingUrl: string;
  googleHotelsUrl: string;
  airbnbUrl: string;
  hoteisComUrl: string;
}

export interface HotelOption {
  id: string;
  name: string;
  neighborhood: string;
  category: string; // Ex: "Hotel 4★", "Pousada Charmosa", "Resort Beira-Mar"
  rating: number;
  reviewsCount: number;
  pricePerNight: number;
  totalStayPrice: number;
  nights: number;
  amenities: string[];
  isLivePrice: boolean;
  sourceLabel: string;
  bookingUrl: string;
}

export interface ItineraryDayPlan {
  day: number;
  title: string;
  morning: string;
  afternoon: string;
  evening: string;
  estimatedDayCostPerPerson: number;
}

export interface RestaurantSpot {
  id: string;
  name: string;
  cuisine: string;
  neighborhood: string;
  priceTier: '$' | '$$' | '$$$';
  avgSpendPerPerson: number;
  highlight: string;
  dealNote?: string;
  isLiveOsm?: boolean;
  mapsUrl: string;
}

export interface BarSpot {
  id: string;
  name: string;
  style: string; // Ex: "Rooftop · Drinks autorais", "Boteco tradicional", "Beach club"
  neighborhood: string;
  avgSpendPerPerson: number;
  highlight: string;
  happyHourNote?: string;
  isLiveOsm?: boolean;
  mapsUrl: string;
}

export interface TourExperience {
  id: string;
  name: string;
  duration: string;
  pricePerPerson: number;
  originalPricePerPerson?: number;
  discountBadge?: string;
  category: 'Passeio' | 'Praia & Barco' | 'Cultura' | 'Gastronomia' | 'Aventura';
  highlight: string;
  bookingUrl: string;
  providerLabel: string;
  includedByDefault?: boolean;
}

export interface DestinationDealsLinks {
  civitatisUrl: string;
  getYourGuideUrl: string;
  tripadvisorRestaurantsUrl: string;
  googleMapsBarsUrl: string;
}

export interface TripBudgetDefaults {
  localTransportPerDay: number;
  foodEconomicPerDay: number;
  foodBalancedPerDay: number;
  foodPremiumPerDay: number;
}

export interface SafetyGuide {
  level: 'Tranquilo' | 'Atenção moderada' | 'Atenção redobrada em áreas centrais';
  summary: string;
  safeNeighborhoods: string[];
  practicalTips: string[];
  emergencyNote: string;
}

export type MapPoiCategory = 'restaurant' | 'bar' | 'shop' | 'tourism' | 'hotel';

export interface MapPoiPin {
  id: string;
  name: string;
  category: MapPoiCategory;
  lat: number;
  lon: number;
  subtitle: string;
  priceHint?: string;
  mapsUrl: string;
  isLiveOsm?: boolean;
}

export interface DestinationPhoto {
  url: string;
  title: string;
  subtitle: string;
  credit?: string;
}

export interface DestinationCompleteBundle {
  destinationCode: string;
  city: string;
  state: string;
  checkInIso: string;
  checkOutIso: string;
  nights: number;
  passengers: number;
  photos?: DestinationPhoto[];
  mapCenter: { lat: number; lon: number };
  mapPins: MapPoiPin[];
  weather: DestinationWeather;
  hotels: HotelOption[];
  hotelLinks: HotelBookingLinks;
  dealsLinks: DestinationDealsLinks;
  itinerary: ItineraryDayPlan[];
  topAttractions: Array<{ name: string; tip: string }>;
  restaurants: RestaurantSpot[];
  bars: BarSpot[];
  tours: TourExperience[];
  budgetDefaults: TripBudgetDefaults;
  livePlacesInfo: {
    osmLiveCount: number;
    sourceLabel: string;
  };
  safety: SafetyGuide;
  flightPlusHotelEstimate?: {
    flightPerPerson: number;
    hotelTotal: number;
    packageTotal: number;
    packagePerPerson: number;
  };
}

export interface LiveFlightSearchSummary {
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationCity: string;
  destinationState: string;
  departureDateIso: string;
  returnDateIso: string;
  departureDatePt: string;
  returnDatePt: string;
  stayDays: number;
  passengers: number;
  links: RealBookingLinks;
  requiresApiKey: boolean;
  notice: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  extractedFields?: string[];
  scopeWarnings?: string[];
  quickReplies?: string[];
  visualDestinationCodes?: string[];
  routePreview?: {
    originCode: string;
    destinationCodes: string[];
  };
  inlineFlights?: FlightOpportunity[];
  liveSearchSummary?: LiveFlightSearchSummary;
  destinationBundle?: DestinationCompleteBundle;
  isLoadingDetails?: boolean;
  loadingDetailsLabel?: string;
  aiMeta?: {
    provider: AIProviderId;
    providerLabel: string;
    model: string;
    latencyMs: number;
    isRealAI: boolean;
  };
}

export interface NearbyDateOption {
  id: string;
  departureDate: string;
  returnDate: string;
  departureDateIso: string;
  returnDateIso: string;
  durationDays: number;
  pricePerPerson: number;
  totalPrice: number;
  differenceFromMain: number;
}

export interface FlightOpportunity {
  id: string;
  destinationCode: DestinationCode;
  destinationCity: string;
  destinationState: string;
  originAirport: string;
  originName: string;
  departureDate: string;       // Ex: "14 de dezembro"
  returnDate: string;          // Ex: "20 de dezembro"
  departureDateIso: string;    // Ex: "2026-12-14"
  returnDateIso: string;       // Ex: "2026-12-20"
  departureTime: string;       // Ex: "08:15"
  arrivalTime: string;         // Ex: "11:25"
  returnDepartureTime: string; // Ex: "15:40"
  returnArrivalTime: string;   // Ex: "18:55"
  flightDurationOut: string;   // Ex: "3h10"
  flightDurationBack: string;  // Ex: "3h15"
  stayDays: number;
  airline: string;             // Ex: "LATAM", "GOL", "Azul", "Azul Conecta", "Abaeté"
  airlineCode: AirlineCode;
  flightNumbers: string;       // Ex: "LA 3342 (ida) · LA 3345 (volta)"
  isDirect: boolean;
  stopsOut: number;
  stopsBack: number;
  connectionInfoOut?: string;  // Ex: "1 conexão em CGH (1h00)"
  connectionInfoBack?: string; // Ex: "1 conexão em GIG (1h20)"
  aircraft?: string;
  carbonKg?: number | null;
  travelClass: 'Econômica';
  pricePerPerson: number;
  totalPrice: number;
  passengers: number;
  baggagePolicy: string;
  baggageDetails: string[];
  verifiedMinutesAgo: number;
  verifiedAtFormatted: string;
  referencePricePerPerson: number | null;
  referenceSourceNote: string;
  discountPercentage: number | null;
  priceLevel?: 'low' | 'typical' | 'high' | null;
  aiExplanation: string;
  aiProviderUsed?: string;
  caveats: string[];
  bookingLinks: RealBookingLinks;
  demoPartnerUrl: string;      // Mantido por compatibilidade, aponta para bookingLinks.primaryAirlineUrl
  dataSource: FlightDataSource;
  dataSourceLabel: string;
  isLivePrice: boolean;
  isDemoData: boolean;
  nearbyDates: NearbyDateOption[];
}

export interface IntegrationsPublicStatus {
  ai: {
    activeChain: string[];
    primaryProvider: AIProviderId;
    providers: {
      gemini: { configured: boolean; maskedKey: string; model: string; freeTier: string; signupUrl: string };
      groq: { configured: boolean; maskedKey: string; model: string; freeTier: string; signupUrl: string };
    };
  };
  flights: {
    mode: 'LIVE_MULTI_API' | 'LIVE_LINKS_ONLY';
    providers: {
      serpapi: { configured: boolean; maskedKey: string; freeTier: string; signupUrl: string };
      searchapi: { configured: boolean; maskedKey: string; freeTier: string; signupUrl: string };
      travelpayouts: { configured: boolean; maskedKey: string; freeTier: string; signupUrl: string };
    };
  };
  cacheEntries: number;
}

export interface IntegrationTestResult {
  provider: string;
  ok: boolean;
  latencyMs: number;
  modelOrSource?: string;
  message: string;
}

export type IrrelevantReason =
  | 'preco_alto'
  | 'destino_indesejado'
  | 'datas_inadequadas'
  | 'horario_ruim';

export interface OpportunityFeedback {
  opportunityId: string;
  destinationCity: string;
  pricePerPerson: number;
  reason: IrrelevantReason;
  reasonLabel: string;
  timestamp: string;
}

export type PurchaseOutcome =
  | 'bought'
  | 'unavailable'
  | 'waiting'
  | 'evaluating';

export interface PurchaseDeclaration {
  opportunityId: string;
  destinationCity: string;
  pricePerPerson: number;
  totalPrice: number;
  outcome: PurchaseOutcome;
  outcomeLabel: string;
  timestamp: string;
  unverifiedUserDeclaration: true;
}

export interface AlertRecord {
  id: string;
  userId: string;
  status: 'active' | 'paused' | 'completed';
  criteria: TravelCriteria;
  createdAt: string;
  lastCheckedAt: string;
  emailsSentCount: number;
  emailOpened: boolean;
  opportunities: FlightOpportunity[];
  historyOpportunities: FlightOpportunity[];
  feedbacks: OpportunityFeedback[];
  declarations: PurchaseDeclaration[];
  lastSearchMeta?: {
    sourcesUsed: string[];
    isLive: boolean;
    aiAnalyzedBy?: string;
    totalCandidatesChecked: number;
    cached?: boolean;
  };
}

export type TelemetryEventType =
  | 'alert_started'
  | 'alert_config_completed'
  | 'alert_activated'
  | 'alert_sent'
  | 'alert_opened'
  | 'offer_viewed'
  | 'offer_click_buy'
  | 'offer_redirect'
  | 'purchase_declared'
  | 'offer_irrelevant';

export interface TelemetryEvent {
  id: string;
  userId: string;
  eventType: TelemetryEventType;
  metadata?: Record<string, string | number | boolean>;
  timestamp: string;
}

export interface ValidationMetricsSummary {
  totalUniqueUsers: number;
  countsByUser: Record<TelemetryEventType, number>;
  rawEventCounts: Record<TelemetryEventType, number>;
  usersWithOpportunities: number;
  rates: {
    alertCompletionRate: {
      value: number;
      numerator: number;
      denominator: number;
      formula: string;
    };
    alertOpenRate: {
      value: number;
      numerator: number;
      denominator: number;
      formula: string;
    };
    offerViewRate: {
      value: number;
      numerator: number;
      denominator: number;
      formula: string;
    };
    coreBuyClickRate: {
      value: number;
      numerator: number;
      denominator: number;
      formula: string;
    };
    declaredPurchaseRate: {
      value: number;
      numerator: number;
      denominator: number;
      formula: string;
    };
    irrelevantOfferRate: {
      value: number;
      numerator: number;
      denominator: number;
      formula: string;
    };
  };
  irrelevantReasonsBreakdown: Record<string, number>;
  recentEvents: TelemetryEvent[];
}
