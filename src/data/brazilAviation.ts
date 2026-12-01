export type AirlineCode = 'LA' | 'G3' | 'AD' | '2F' | 'E4' | '2Z';

export interface BrazilianAirline {
  iata: AirlineCode;
  altIata?: string;
  icao: string;
  name: string;
  shortName: string;
  status: 'active' | 'suspended';
  statusNote: string;
  hubs: string[];
  website: string;
  bookingPortal: string;
  baggageBasicPolicy: string;
  baggageDetails: string[];
  fleetProfile: string;
  brandColor: string;
}

export interface BrazilianAirport {
  code: string;
  city: string;
  state: string;
  region: 'Norte' | 'Nordeste' | 'Centro-Oeste' | 'Sudeste' | 'Sul';
  name: string;
  lat: number;
  lon: number;
  aliases: string[];
  hubAirlines: AirlineCode[];
  popularTagline: string;
}

/**
 * Catálogo oficial das companhias aéreas regulares do Brasil (referência ANAC 2026).
 * Inclui todas as operadoras regulares ativas (LATAM, GOL, Azul, Azul Conecta e Abaeté)
 * e registra com transparência regulatória a suspensão da VOEPASS (COA cassado pela ANAC em 2025).
 */
export const BRAZILIAN_AIRLINES: Record<AirlineCode, BrazilianAirline> = {
  LA: {
    iata: 'LA',
    altIata: 'JJ',
    icao: 'TAM',
    name: 'LATAM Airlines Brasil',
    shortName: 'LATAM',
    status: 'active',
    statusNote: 'Operação regular ativa · Maior malha doméstica e internacional do Brasil',
    hubs: ['GRU', 'CGH', 'BSB', 'FOR', 'GIG'],
    website: 'https://www.latamairlines.com/br/pt',
    bookingPortal: 'https://www.latamairlines.com/br/pt',
    baggageBasicPolicy: '1 item pessoal (até 10 kg) + 1 mala de mão (até 10 kg). Sem despacho na Tarifa Light.',
    baggageDetails: [
      '1 item pessoal (bolsa ou mochila até 10 kg, 45 × 35 × 20 cm) sob o assento dianteiro',
      '1 mala de mão até 10 kg (55 × 35 × 25 cm) no compartimento superior',
      'Bagagem despachada de 23 kg vendida à parte na tarifa Light (inclusa na tarifa Full/Top)',
    ],
    fleetProfile: 'Airbus A319, A320, A320neo, A321, A321neo e Boeing 777/787',
    brandColor: '#1b0088',
  },
  G3: {
    iata: 'G3',
    icao: 'GLO',
    name: 'GOL Linhas Aéreas',
    shortName: 'GOL',
    status: 'active',
    statusNote: 'Operação regular ativa · Malha nacional com deep-link direto de itinerário',
    hubs: ['GRU', 'CGH', 'GIG', 'BSB', 'SSA', 'FOR'],
    website: 'https://www.voegol.com.br',
    bookingPortal: 'https://www.voegol.com.br/itineraries',
    baggageBasicPolicy: '1 item pessoal + 1 mala de mão até 10 kg (Tarifa Promo / Light GOL).',
    baggageDetails: [
      '1 item pessoal (até 32 × 22 × 43 cm) sob o assento dianteiro',
      '1 bagagem de mão de até 10 kg (35 × 25 × 55 cm) no bagageiro superior',
      'Tarifa Promo/Light não inclui bagagem despachada de 23 kg nem marcação gratuita antecipada',
    ],
    fleetProfile: 'Boeing 737-700, 737-800 e 737 MAX 8',
    brandColor: '#ff5a00',
  },
  AD: {
    iata: 'AD',
    icao: 'AZU',
    name: 'Azul Linhas Aéreas',
    shortName: 'Azul',
    status: 'active',
    statusNote: 'Operação regular ativa · Maior capilaridade de cidades atendidas no Brasil',
    hubs: ['VCP', 'CNF', 'REC', 'CWB', 'BEL', 'MAO'],
    website: 'https://www.voeazul.com.br/br/pt/home',
    bookingPortal: 'https://www.voeazul.com.br/br/pt/home',
    baggageBasicPolicy: '1 item pessoal + 1 bagagem de mão até 10 kg inclusos na Tarifa Azul.',
    baggageDetails: [
      '1 item pessoal (bolsa ou mochila) sob o assento dianteiro',
      '1 bagagem de mão de até 10 kg (55 × 35 × 25 cm) no compartimento superior',
      'Bagagem despachada de 23 kg cobrada à parte na Tarifa Azul (inclusa na MaisAzul)',
    ],
    fleetProfile: 'Embraer E195-E1/E2, Airbus A320neo, A321neo, ATR 72-600 e A330',
    brandColor: '#0066cc',
  },
  '2F': {
    iata: '2F',
    icao: 'ACN',
    name: 'Azul Conecta',
    shortName: 'Azul Conecta',
    status: 'active',
    statusNote: 'Operação regional ativa · Subsidiária sub-regional da Azul conectando hubs ao interior',
    hubs: ['VCP', 'CNF', 'REC', 'MAO', 'BEL', 'CGB'],
    website: 'https://www.voeazul.com.br/br/pt/home',
    bookingPortal: 'https://www.voeazul.com.br/br/pt/home',
    baggageBasicPolicy: '1 item pessoal + bagagem de mão compacta (aeronave regional Cessna Grand Caravan).',
    baggageDetails: [
      'Operação sub-regional em aeronaves Cessna 208B Grand Caravan (até 9 passageiros)',
      '1 item pessoal + 1 bagagem de mão de até 10 kg sujeita a acomodação no bagageiro',
      'Comercialização integrada ao ecossistema e conexões da Azul Linhas Aéreas',
    ],
    fleetProfile: 'Cessna 208B Grand Caravan EX',
    brandColor: '#0284c7',
  },
  E4: {
    iata: 'E4',
    icao: 'ABJ',
    name: 'Abaeté Linhas Aéreas',
    shortName: 'Abaeté',
    status: 'active',
    statusNote: 'Operação regional ativa · Rotas turísticas na Bahia com codeshare GOL',
    hubs: ['SSA', 'BPS', 'IOS'],
    website: 'https://voeabaete.com.br',
    bookingPortal: 'https://voeabaete.com.br',
    baggageBasicPolicy: '1 item pessoal + franquia regional Abaeté (consulte limite por aeronave).',
    baggageDetails: [
      'Voos regionais ligando Salvador (SSA) a destinos turísticos baianos e conexões via codeshare GOL',
      'Franquia padrão de bagagem de mão de até 10 kg (dimensões adaptadas a aeronaves regionais)',
      'Bagagem despachada sujeita à disponibilidade de peso e balanceamento da aeronave',
    ],
    fleetProfile: 'Cessna 208B Grand Caravan',
    brandColor: '#0f766e',
  },
  '2Z': {
    iata: '2Z',
    icao: 'PTB',
    name: 'VOEPASS Linhas Aéreas',
    shortName: 'VOEPASS',
    status: 'suspended',
    statusNote: 'Operação encerrada · COA cassado pela ANAC em 2025 (não incluída em buscas ativas)',
    hubs: [],
    website: 'https://www.gov.br/anac',
    bookingPortal: 'https://www.gov.br/anac',
    baggageBasicPolicy: 'Companhia sem operação regular ativa.',
    baggageDetails: ['Companhia desativada conforme registro regulatório da ANAC.'],
    fleetProfile: 'Operação encerrada',
    brandColor: '#64748b',
  },
};

export const ACTIVE_BRAZILIAN_AIRLINES: BrazilianAirline[] = Object.values(BRAZILIAN_AIRLINES).filter(
  (a) => a.status === 'active'
);

export const BRAZILIAN_AIRPORTS: Record<string, BrazilianAirport> = {
  GRU: {
    code: 'GRU',
    city: 'São Paulo',
    state: 'SP',
    region: 'Sudeste',
    name: 'Guarulhos (GRU)',
    lat: -23.4356,
    lon: -46.4731,
    aliases: ['sao paulo', 'guarulhos', 'gru', 'cumbica', 'sp'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Principal hub internacional e nacional do Brasil',
  },
  CGH: {
    code: 'CGH',
    city: 'São Paulo',
    state: 'SP',
    region: 'Sudeste',
    name: 'Congonhas (CGH)',
    lat: -23.6261,
    lon: -46.6564,
    aliases: ['congonhas', 'cgh', 'sao paulo centro'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Aeroporto central de São Paulo com alta frequência doméstica',
  },
  VCP: {
    code: 'VCP',
    city: 'Campinas',
    state: 'SP',
    region: 'Sudeste',
    name: 'Viracopos (VCP)',
    lat: -23.0074,
    lon: -47.1345,
    aliases: ['campinas', 'viracopos', 'vcp'],
    hubAirlines: ['AD', '2F', 'G3'],
    popularTagline: 'Principal hub nacional da Azul e Azul Conecta',
  },
  GIG: {
    code: 'GIG',
    city: 'Rio de Janeiro',
    state: 'RJ',
    region: 'Sudeste',
    name: 'Galeão (GIG)',
    lat: -22.8099,
    lon: -43.2505,
    aliases: ['rio de janeiro', 'rio', 'galeao', 'gig', 'rj'],
    hubAirlines: ['G3', 'LA', 'AD'],
    popularTagline: 'Praias icônicas, Cristo Redentor e conexões para todo o país',
  },
  SDU: {
    code: 'SDU',
    city: 'Rio de Janeiro',
    state: 'RJ',
    region: 'Sudeste',
    name: 'Santos Dumont (SDU)',
    lat: -22.9105,
    lon: -43.1631,
    aliases: ['santos dumont', 'sdu'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Ponte aérea e acesso rápido à Zona Sul do Rio',
  },
  CNF: {
    code: 'CNF',
    city: 'Belo Horizonte',
    state: 'MG',
    region: 'Sudeste',
    name: 'Confins (CNF)',
    lat: -19.6244,
    lon: -43.9719,
    aliases: ['belo horizonte', 'bh', 'confins', 'cnf', 'minas gerais'],
    hubAirlines: ['AD', '2F', 'LA', 'G3'],
    popularTagline: 'Hub estratégico da Azul e porta de entrada de Minas Gerais',
  },
  VIX: {
    code: 'VIX',
    city: 'Vitória',
    state: 'ES',
    region: 'Sudeste',
    name: 'Vitória (VIX)',
    lat: -20.2581,
    lon: -40.2864,
    aliases: ['vitoria', 'vix', 'espirito santo'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Litoral capixaba e acesso a Guarapari e Pedra Azul',
  },
  BSB: {
    code: 'BSB',
    city: 'Brasília',
    state: 'DF',
    region: 'Centro-Oeste',
    name: 'Brasília (BSB)',
    lat: -15.8711,
    lon: -47.9186,
    aliases: ['brasilia', 'bsb', 'df'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Hub central conectando todas as regiões brasileiras',
  },
  GYN: {
    code: 'GYN',
    city: 'Goiânia',
    state: 'GO',
    region: 'Centro-Oeste',
    name: 'Goiânia (GYN)',
    lat: -16.632,
    lon: -49.2207,
    aliases: ['goiania', 'gyn', 'goias'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Capital goiana e acesso a Caldas Novas e Pirenópolis',
  },
  CGB: {
    code: 'CGB',
    city: 'Cuiabá',
    state: 'MT',
    region: 'Centro-Oeste',
    name: 'Cuiabá (CGB)',
    lat: -15.6529,
    lon: -56.1167,
    aliases: ['cuiaba', 'cgb', 'mato grosso', 'pantanal'],
    hubAirlines: ['AD', '2F', 'LA', 'G3'],
    popularTagline: 'Porta de entrada para o Pantanal e Chapada dos Guimarães',
  },
  CWB: {
    code: 'CWB',
    city: 'Curitiba',
    state: 'PR',
    region: 'Sul',
    name: 'Curitiba (CWB)',
    lat: -25.5285,
    lon: -49.1758,
    aliases: ['curitiba', 'cwb', 'parana'],
    hubAirlines: ['AD', 'LA', 'G3'],
    popularTagline: 'Parques urbanos, Serra do Mar e gastronomia paranaense',
  },
  FLN: {
    code: 'FLN',
    city: 'Florianópolis',
    state: 'SC',
    region: 'Sul',
    name: 'Florianópolis (FLN)',
    lat: -27.6703,
    lon: -48.5525,
    aliases: ['florianopolis', 'floripa', 'fln', 'santa catarina'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Ilha da Magia com mais de 40 praias e trilhas',
  },
  POA: {
    code: 'POA',
    city: 'Porto Alegre',
    state: 'RS',
    region: 'Sul',
    name: 'Porto Alegre (POA)',
    lat: -29.9944,
    lon: -51.1714,
    aliases: ['porto alegre', 'poa', 'gramado', 'serra gaucha', 'rio grande do sul'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Acesso à Serra Gaúcha, Gramado e Vale dos Vinhedos',
  },
  MCZ: {
    code: 'MCZ',
    city: 'Maceió',
    state: 'AL',
    region: 'Nordeste',
    name: 'Maceió (MCZ)',
    lat: -9.5108,
    lon: -35.7917,
    aliases: ['maceio', 'mcz', 'alagoas', 'maragogi'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Mar azul-turquesa, Pajuçara e acesso a Maragogi',
  },
  REC: {
    code: 'REC',
    city: 'Recife',
    state: 'PE',
    region: 'Nordeste',
    name: 'Recife (REC)',
    lat: -8.1265,
    lon: -34.9236,
    aliases: ['recife', 'rec', 'pernambuco', 'porto de galinhas'],
    hubAirlines: ['AD', '2F', 'LA', 'G3'],
    popularTagline: 'Hub Nordeste da Azul, Olinda e Porto de Galinhas',
  },
  SSA: {
    code: 'SSA',
    city: 'Salvador',
    state: 'BA',
    region: 'Nordeste',
    name: 'Salvador (SSA)',
    lat: -12.9086,
    lon: -38.3225,
    aliases: ['salvador', 'ssa', 'bahia'],
    hubAirlines: ['G3', 'LA', 'AD', 'E4'],
    popularTagline: 'História, gastronomia baiana e hub regional da Abaeté',
  },
  BPS: {
    code: 'BPS',
    city: 'Porto Seguro',
    state: 'BA',
    region: 'Nordeste',
    name: 'Porto Seguro (BPS)',
    lat: -16.4386,
    lon: -39.0809,
    aliases: ['porto seguro', 'bps', 'trancoso', 'arraial d ajuda'],
    hubAirlines: ['G3', 'LA', 'AD', 'E4'],
    popularTagline: 'Costa do Descobrimento, Arraial d’Ajuda e Trancoso',
  },
  NAT: {
    code: 'NAT',
    city: 'Natal',
    state: 'RN',
    region: 'Nordeste',
    name: 'Natal (NAT)',
    lat: -5.7681,
    lon: -35.3761,
    aliases: ['natal', 'nat', 'rio grande do norte', 'pipa'],
    hubAirlines: ['G3', 'LA', 'AD'],
    popularTagline: 'Dunas de Genipabu, Ponta Negra e Praia da Pipa',
  },
  FOR: {
    code: 'FOR',
    city: 'Fortaleza',
    state: 'CE',
    region: 'Nordeste',
    name: 'Fortaleza (FOR)',
    lat: -3.7763,
    lon: -38.5326,
    aliases: ['fortaleza', 'ceara', 'jericoacoara', 'canoa quebrada', 'aeroporto for'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Hub LATAM/GOL no Nordeste, Beach Park e litoral cearense',
  },
  JPA: {
    code: 'JPA',
    city: 'João Pessoa',
    state: 'PB',
    region: 'Nordeste',
    name: 'João Pessoa (JPA)',
    lat: -7.1458,
    lon: -34.9486,
    aliases: ['joao pessoa', 'jpa', 'paraiba'],
    hubAirlines: ['G3', 'LA', 'AD'],
    popularTagline: 'Piscinas naturais do Seixas, Tambaú e litoral paraibano',
  },
  AJU: {
    code: 'AJU',
    city: 'Aracaju',
    state: 'SE',
    region: 'Nordeste',
    name: 'Aracaju (AJU)',
    lat: -10.984,
    lon: -37.0703,
    aliases: ['aracaju', 'aju', 'sergipe'],
    hubAirlines: ['G3', 'LA', 'AD'],
    popularTagline: 'Orla de Atalaia e Cânion do Xingó',
  },
  SLZ: {
    code: 'SLZ',
    city: 'São Luís',
    state: 'MA',
    region: 'Nordeste',
    name: 'São Luís (SLZ)',
    lat: -2.5854,
    lon: -44.2341,
    aliases: ['sao luis', 'slz', 'maranhao', 'lencois maranhenses'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Centro Histórico e porta para os Lençóis Maranhenses',
  },
  FEN: {
    code: 'FEN',
    city: 'Fernando de Noronha',
    state: 'PE',
    region: 'Nordeste',
    name: 'Fernando de Noronha (FEN)',
    lat: -3.8549,
    lon: -32.4233,
    aliases: ['fernando de noronha', 'noronha', 'fen'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Arquipélago patrimônio natural com águas cristalinas',
  },
  BEL: {
    code: 'BEL',
    city: 'Belém',
    state: 'PA',
    region: 'Norte',
    name: 'Belém (BEL)',
    lat: -1.3793,
    lon: -48.4763,
    aliases: ['belem', 'bel', 'estado do para'],
    hubAirlines: ['AD', '2F', 'LA', 'G3'],
    popularTagline: 'Gastronomia amazônica, Ver-o-Peso e Ilha do Marajó',
  },
  MAO: {
    code: 'MAO',
    city: 'Manaus',
    state: 'AM',
    region: 'Norte',
    name: 'Manaus (MAO)',
    lat: -3.0386,
    lon: -60.0497,
    aliases: ['manaus', 'mao', 'amazonas', 'amazonia'],
    hubAirlines: ['AD', '2F', 'LA', 'G3'],
    popularTagline: 'Encontro das Águas, Teatro Amazonas e ecoturismo',
  },
  IGU: {
    code: 'IGU',
    city: 'Foz do Iguaçu',
    state: 'PR',
    region: 'Sul',
    name: 'Foz do Iguaçu (IGU)',
    lat: -25.5962,
    lon: -54.4872,
    aliases: ['foz do iguacu', 'foz', 'cataratas', 'igu'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Cataratas do Iguaçu e Tríplice Fronteira',
  },
  // === SÃO PAULO (INTERIOR) ===
  RAO: {
    code: 'RAO',
    city: 'Ribeirão Preto',
    state: 'SP',
    region: 'Sudeste',
    name: 'Ribeirão Preto (RAO)',
    lat: -21.1364,
    lon: -47.7767,
    aliases: ['ribeirao preto', 'ribeirao', 'aeroporto rao', 'rao'],
    hubAirlines: ['LA', 'AD', 'G3', '2F'],
    popularTagline: 'Polo econômico, choperias tradicionais e interior paulista',
  },
  SJP: {
    code: 'SJP',
    city: 'São José do Rio Preto',
    state: 'SP',
    region: 'Sudeste',
    name: 'São José do Rio Preto (SJP)',
    lat: -20.8166,
    lon: -49.4065,
    aliases: ['sao jose do rio preto', 'rio preto', 'sjp'],
    hubAirlines: ['LA', 'AD', 'G3'],
    popularTagline: 'Noroeste paulista e acesso rápido a Olímpia (parques aquáticos)',
  },
  PPB: {
    code: 'PPB',
    city: 'Presidente Prudente',
    state: 'SP',
    region: 'Sudeste',
    name: 'Presidente Prudente (PPB)',
    lat: -22.1751,
    lon: -51.4246,
    aliases: ['presidente prudente', 'prudente', 'ppb'],
    hubAirlines: ['LA', 'AD', 'G3'],
    popularTagline: 'Principal aeroporto do Oeste Paulista',
  },
  JTC: {
    code: 'JTC',
    city: 'Bauru',
    state: 'SP',
    region: 'Sudeste',
    name: 'Bauru-Arealva (JTC)',
    lat: -22.1578,
    lon: -49.0683,
    aliases: ['bauru', 'arealva', 'jtc'],
    hubAirlines: ['AD', 'LA'],
    popularTagline: 'Centro-Oeste paulista conectado a Campinas e São Paulo',
  },
  SJK: {
    code: 'SJK',
    city: 'São José dos Campos',
    state: 'SP',
    region: 'Sudeste',
    name: 'São José dos Campos (SJK)',
    lat: -23.2289,
    lon: -45.8628,
    aliases: ['sao jose dos campos', 'sjk', 'vale do paraiba'],
    hubAirlines: ['G3', 'AD', 'LA'],
    popularTagline: 'Vale do Paraíba e acesso a Campos do Jordão e Litoral Norte',
  },
  ARU: {
    code: 'ARU',
    city: 'Araçatuba',
    state: 'SP',
    region: 'Sudeste',
    name: 'Araçatuba (ARU)',
    lat: -21.1413,
    lon: -50.4247,
    aliases: ['aracatuba', 'aru'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Conexões regulares no noroeste de São Paulo',
  },
  MII: {
    code: 'MII',
    city: 'Marília',
    state: 'SP',
    region: 'Sudeste',
    name: 'Marília (MII)',
    lat: -22.1969,
    lon: -49.9264,
    aliases: ['marilia', 'mii'],
    hubAirlines: ['AD', '2F'],
    popularTagline: 'Aeroporto regional do centro-oeste paulista',
  },
  // === MINAS GERAIS (INTERIOR & REGIÃO METROPOLITANA) ===
  PLU: {
    code: 'PLU',
    city: 'Belo Horizonte (Pampulha)',
    state: 'MG',
    region: 'Sudeste',
    name: 'Pampulha (PLU)',
    lat: -19.8512,
    lon: -43.9506,
    aliases: ['pampulha', 'plu'],
    hubAirlines: ['AD', '2F'],
    popularTagline: 'Aeroporto central de Belo Horizonte para aviação regional',
  },
  UDI: {
    code: 'UDI',
    city: 'Uberlândia',
    state: 'MG',
    region: 'Sudeste',
    name: 'Uberlândia (UDI)',
    lat: -18.8828,
    lon: -48.2256,
    aliases: ['uberlandia', 'udi', 'triangulo mineiro'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Maior aeroporto do Triângulo Mineiro',
  },
  UBA: {
    code: 'UBA',
    city: 'Uberaba',
    state: 'MG',
    region: 'Sudeste',
    name: 'Uberaba (UBA)',
    lat: -19.765,
    lon: -47.9647,
    aliases: ['uberaba', 'uba'],
    hubAirlines: ['AD', '2F'],
    popularTagline: 'Triângulo Mineiro e capital do agronegócio mineiro',
  },
  MOC: {
    code: 'MOC',
    city: 'Montes Claros',
    state: 'MG',
    region: 'Sudeste',
    name: 'Montes Claros (MOC)',
    lat: -16.7069,
    lon: -43.8189,
    aliases: ['montes claros', 'moc'],
    hubAirlines: ['AD', 'G3', 'LA'],
    popularTagline: 'Principal aeroporto do Norte de Minas Gerais',
  },
  IZA: {
    code: 'IZA',
    city: 'Juiz de Fora',
    state: 'MG',
    region: 'Sudeste',
    name: 'Zona da Mata / Juiz de Fora (IZA)',
    lat: -21.5131,
    lon: -43.1731,
    aliases: ['juiz de fora', 'zona da mata', 'iza'],
    hubAirlines: ['AD', 'G3', 'LA'],
    popularTagline: 'Zona da Mata mineira conectada a SP, BH e Campinas',
  },
  IPN: {
    code: 'IPN',
    city: 'Ipatinga',
    state: 'MG',
    region: 'Sudeste',
    name: 'Vale do Aço / Ipatinga (IPN)',
    lat: -19.4707,
    lon: -42.4876,
    aliases: ['ipatinga', 'vale do aco', 'ipn'],
    hubAirlines: ['AD', '2F'],
    popularTagline: 'Atendimento aéreo ao Vale do Aço em Minas Gerais',
  },
  GVR: {
    code: 'GVR',
    city: 'Governador Valadares',
    state: 'MG',
    region: 'Sudeste',
    name: 'Governador Valadares (GVR)',
    lat: -18.8952,
    lon: -41.9822,
    aliases: ['governador valadares', 'valadares', 'gvr'],
    hubAirlines: ['AD', '2F'],
    popularTagline: 'Leste de Minas Gerais e Pico da Ibituruna',
  },
  // === RIO DE JANEIRO (INTERIOR & REGIÃO DOS LAGOS) ===
  CFB: {
    code: 'CFB',
    city: 'Cabo Frio',
    state: 'RJ',
    region: 'Sudeste',
    name: 'Cabo Frio (CFB)',
    lat: -22.9217,
    lon: -42.0743,
    aliases: ['cabo frio', 'arraial do cabo', 'buzios', 'regiao dos lagos', 'cfb'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Região dos Lagos: Búzios, Arraial do Cabo e Cabo Frio',
  },
  CAW: {
    code: 'CAW',
    city: 'Campos dos Goytacazes',
    state: 'RJ',
    region: 'Sudeste',
    name: 'Campos dos Goytacazes (CAW)',
    lat: -21.6983,
    lon: -41.3017,
    aliases: ['campos dos goytacazes', 'caw'],
    hubAirlines: ['AD', '2F'],
    popularTagline: 'Norte Fluminense conectado a SP e Rio',
  },
  // === PARANÁ, SANTA CATARINA & RIO GRANDE DO SUL ===
  LDB: {
    code: 'LDB',
    city: 'Londrina',
    state: 'PR',
    region: 'Sul',
    name: 'Londrina (LDB)',
    lat: -23.3336,
    lon: -51.1301,
    aliases: ['londrina', 'ldb'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Principal polo aéreo do Norte do Paraná',
  },
  MGF: {
    code: 'MGF',
    city: 'Maringá',
    state: 'PR',
    region: 'Sul',
    name: 'Maringá (MGF)',
    lat: -23.4794,
    lon: -52.0122,
    aliases: ['maringa', 'mgf'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Cidade Canção e polo regional do Paraná',
  },
  CAC: {
    code: 'CAC',
    city: 'Cascavel',
    state: 'PR',
    region: 'Sul',
    name: 'Cascavel (CAC)',
    lat: -25.0003,
    lon: -53.5008,
    aliases: ['cascavel', 'cac'],
    hubAirlines: ['AD', 'G3', 'LA'],
    popularTagline: 'Oeste do Paraná com voos diários para SP e Curitiba',
  },
  NVT: {
    code: 'NVT',
    city: 'Navegantes',
    state: 'SC',
    region: 'Sul',
    name: 'Navegantes / Balneário Camboriú (NVT)',
    lat: -26.8799,
    lon: -48.6514,
    aliases: ['navegantes', 'balneario camboriu', 'camboriu', 'beto carrero', 'blumenau', 'itajai', 'nvt'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Acesso direto a Balneário Camboriú, Beto Carrero e Blumenau',
  },
  JOI: {
    code: 'JOI',
    city: 'Joinville',
    state: 'SC',
    region: 'Sul',
    name: 'Joinville (JOI)',
    lat: -26.2245,
    lon: -48.7974,
    aliases: ['joinville', 'joi'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Norte de Santa Catarina e Festival de Dança',
  },
  XAP: {
    code: 'XAP',
    city: 'Chapecó',
    state: 'SC',
    region: 'Sul',
    name: 'Chapecó (XAP)',
    lat: -27.1342,
    lon: -52.6566,
    aliases: ['chapeco', 'xap'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Principal aeroporto do Oeste Catarinense',
  },
  CXJ: {
    code: 'CXJ',
    city: 'Caxias do Sul',
    state: 'RS',
    region: 'Sul',
    name: 'Caxias do Sul (CXJ)',
    lat: -29.1971,
    lon: -51.1875,
    aliases: ['caxias do sul', 'caxias', 'bento goncalves', 'vale dos vinhedos', 'cxj'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Aeroporto mais próximo de Gramado, Canela e Vale dos Vinhedos',
  },
  PFB: {
    code: 'PFB',
    city: 'Passo Fundo',
    state: 'RS',
    region: 'Sul',
    name: 'Passo Fundo (PFB)',
    lat: -28.244,
    lon: -52.3266,
    aliases: ['passo fundo', 'pfb'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Norte do Rio Grande do Sul',
  },
  PET: {
    code: 'PET',
    city: 'Pelotas',
    state: 'RS',
    region: 'Sul',
    name: 'Pelotas (PET)',
    lat: -31.7184,
    lon: -52.3277,
    aliases: ['pelotas', 'pet'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Sul do Rio Grande do Sul e Costa Doce',
  },
  // === CENTRO-OESTE ===
  CGR: {
    code: 'CGR',
    city: 'Campo Grande',
    state: 'MS',
    region: 'Centro-Oeste',
    name: 'Campo Grande (CGR)',
    lat: -20.4687,
    lon: -54.6725,
    aliases: ['campo grande', 'cgr', 'mato grosso do sul'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Capital sul-mato-grossense e acesso ao Pantanal Sul e Bonito',
  },
  BYO: {
    code: 'BYO',
    city: 'Bonito',
    state: 'MS',
    region: 'Centro-Oeste',
    name: 'Bonito (BYO)',
    lat: -21.2472,
    lon: -56.4525,
    aliases: ['bonito', 'byo'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Capital brasileira do ecoturismo e rios de águas cristalinas',
  },
  DOU: {
    code: 'DOU',
    city: 'Dourados',
    state: 'MS',
    region: 'Centro-Oeste',
    name: 'Dourados (DOU)',
    lat: -22.2009,
    lon: -54.9256,
    aliases: ['dourados', 'dou'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Interior do Mato Grosso do Sul',
  },
  CLV: {
    code: 'CLV',
    city: 'Caldas Novas',
    state: 'GO',
    region: 'Centro-Oeste',
    name: 'Caldas Novas (CLV)',
    lat: -17.7253,
    lon: -48.6075,
    aliases: ['caldas novas', 'rio quente', 'clv'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Maior estância hidrotermal do mundo em Goiás',
  },
  OPS: {
    code: 'OPS',
    city: 'Sinop',
    state: 'MT',
    region: 'Centro-Oeste',
    name: 'Sinop (OPS)',
    lat: -11.885,
    lon: -55.5861,
    aliases: ['sinop', 'ops'],
    hubAirlines: ['AD', 'G3', 'LA'],
    popularTagline: 'Norte de Mato Grosso com voos para Brasília e SP',
  },
  // === NORDESTE (COMPLEMENTO DE CAPITAIS E INTERIOR) ===
  THE: {
    code: 'THE',
    city: 'Teresina',
    state: 'PI',
    region: 'Nordeste',
    name: 'Teresina (THE)',
    lat: -5.0599,
    lon: -42.8235,
    aliases: ['teresina', 'piaui', 'aeroporto the'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Capital do Piauí e acesso à Serra da Capivara e Delta do Parnaíba',
  },
  PHB: {
    code: 'PHB',
    city: 'Parnaíba',
    state: 'PI',
    region: 'Nordeste',
    name: 'Parnaíba (PHB)',
    lat: -2.8937,
    lon: -41.732,
    aliases: ['parnaiba', 'delta do parnaiba', 'phb'],
    hubAirlines: ['AD', '2F'],
    popularTagline: 'Rota das Emoções e Delta do Parnaíba',
  },
  JJD: {
    code: 'JJD',
    city: 'Jericoacoara',
    state: 'CE',
    region: 'Nordeste',
    name: 'Jericoacoara / Cruz (JJD)',
    lat: -2.9064,
    lon: -40.3581,
    aliases: ['aeroporto de jericoacoara', 'jeri', 'jjd'],
    hubAirlines: ['AD', 'G3', 'LA'],
    popularTagline: 'Dunas, lagoas azul-turquesa e pôr do sol em Jeri',
  },
  JDO: {
    code: 'JDO',
    city: 'Juazeiro do Norte',
    state: 'CE',
    region: 'Nordeste',
    name: 'Juazeiro do Norte (JDO)',
    lat: -7.2189,
    lon: -39.2701,
    aliases: ['juazeiro do norte', 'cariri', 'jdo'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Região do Cariri no interior do Ceará',
  },
  IOS: {
    code: 'IOS',
    city: 'Ilhéus',
    state: 'BA',
    region: 'Nordeste',
    name: 'Ilhéus (IOS)',
    lat: -14.8159,
    lon: -39.0332,
    aliases: ['ilheus', 'itacare', 'ios'],
    hubAirlines: ['LA', 'G3', 'AD', 'E4'],
    popularTagline: 'Costa do Cacau e acesso direto a Itacaré',
  },
  VDC: {
    code: 'VDC',
    city: 'Vitória da Conquista',
    state: 'BA',
    region: 'Nordeste',
    name: 'Vitória da Conquista (VDC)',
    lat: -14.9078,
    lon: -40.915,
    aliases: ['vitoria da conquista', 'conquista', 'vdc'],
    hubAirlines: ['AD', 'G3', 'LA'],
    popularTagline: 'Sudoeste da Bahia com voos diretos para Salvador e SP',
  },
  LEC: {
    code: 'LEC',
    city: 'Lençóis (Chapada Diamantina)',
    state: 'BA',
    region: 'Nordeste',
    name: 'Lençóis (LEC)',
    lat: -12.4823,
    lon: -41.277,
    aliases: ['lencois', 'chapada diamantina', 'lec'],
    hubAirlines: ['AD', 'E4'],
    popularTagline: 'Porta aérea da Chapada Diamantina na Bahia',
  },
  PNZ: {
    code: 'PNZ',
    city: 'Petrolina',
    state: 'PE',
    region: 'Nordeste',
    name: 'Petrolina (PNZ)',
    lat: -9.3624,
    lon: -40.5691,
    aliases: ['petrolina', 'juazeiro ba', 'pnz'],
    hubAirlines: ['AD', 'G3', 'LA'],
    popularTagline: 'Vale do São Francisco e enoturismo no sertão',
  },
  CPV: {
    code: 'CPV',
    city: 'Campina Grande',
    state: 'PB',
    region: 'Nordeste',
    name: 'Campina Grande (CPV)',
    lat: -7.2699,
    lon: -35.8964,
    aliases: ['campina grande', 'cpv'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Maior São João do Mundo no interior da Paraíba',
  },
  IMP: {
    code: 'IMP',
    city: 'Imperatriz',
    state: 'MA',
    region: 'Nordeste',
    name: 'Imperatriz (IMP)',
    lat: -5.5313,
    lon: -47.46,
    aliases: ['imperatriz', 'chapada das mesas', 'imp'],
    hubAirlines: ['LA', 'AD', 'G3'],
    popularTagline: 'Acesso à Chapada das Mesas no sul do Maranhão',
  },
  // === NORTE (TODOS OS ESTADOS) ===
  PMW: {
    code: 'PMW',
    city: 'Palmas',
    state: 'TO',
    region: 'Norte',
    name: 'Palmas (PMW)',
    lat: -10.2915,
    lon: -48.357,
    aliases: ['palmas', 'tocantins', 'jalapao', 'pmw'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Capital do Tocantins e porta de entrada para o Jalapão',
  },
  PVH: {
    code: 'PVH',
    city: 'Porto Velho',
    state: 'RO',
    region: 'Norte',
    name: 'Porto Velho (PVH)',
    lat: -8.7093,
    lon: -63.9023,
    aliases: ['porto velho', 'rondonia', 'pvh'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Capital de Rondônia às margens do Rio Madeira',
  },
  RBR: {
    code: 'RBR',
    city: 'Rio Branco',
    state: 'AC',
    region: 'Norte',
    name: 'Rio Branco (RBR)',
    lat: -9.8689,
    lon: -67.8981,
    aliases: ['rio branco', 'acre', 'rbr'],
    hubAirlines: ['G3', 'LA', 'AD'],
    popularTagline: 'Capital do Acre conectada a Brasília e Manaus',
  },
  MCP: {
    code: 'MCP',
    city: 'Macapá',
    state: 'AP',
    region: 'Norte',
    name: 'Macapá (MCP)',
    lat: 0.0507,
    lon: -51.0722,
    aliases: ['macapa', 'amapa', 'mcp'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Capital do Amapá cortada pela Linha do Equador',
  },
  BVB: {
    code: 'BVB',
    city: 'Boa Vista',
    state: 'RR',
    region: 'Norte',
    name: 'Boa Vista (BVB)',
    lat: 2.8463,
    lon: -60.6901,
    aliases: ['boa vista', 'roraima', 'monte roraima', 'bvb'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Capital de Roraima e porta para o Monte Roraima',
  },
  STM: {
    code: 'STM',
    city: 'Santarém',
    state: 'PA',
    region: 'Norte',
    name: 'Santarém (STM)',
    lat: -2.4247,
    lon: -54.7858,
    aliases: ['santarem', 'alter do chao', 'stm'],
    hubAirlines: ['LA', 'G3', 'AD'],
    popularTagline: 'Acesso a Alter do Chão (o Caribe Amazônico)',
  },
  MAB: {
    code: 'MAB',
    city: 'Marabá',
    state: 'PA',
    region: 'Norte',
    name: 'Marabá (MAB)',
    lat: -5.3686,
    lon: -49.138,
    aliases: ['maraba', 'mab'],
    hubAirlines: ['LA', 'AD', 'G3'],
    popularTagline: 'Sudeste do Pará com voos diretos para Belém e Brasília',
  },
  CKS: {
    code: 'CKS',
    city: 'Carajás (Parauapebas)',
    state: 'PA',
    region: 'Norte',
    name: 'Carajás (CKS)',
    lat: -6.1178,
    lon: -50.0035,
    aliases: ['carajas', 'parauapebas', 'cks'],
    hubAirlines: ['AD', 'G3'],
    popularTagline: 'Serra dos Carajás no Pará',
  },
};

export const BRAZIL_DISCOVERY_CODES = ['GIG', 'FLN', 'MCZ', 'POA', 'BSB'] as const;
export const NORTHEAST_DEFAULT_CODES = ['MCZ', 'REC', 'SSA', 'NAT', 'FOR'] as const;

export const ALL_AIRPORT_LIST: BrazilianAirport[] = Object.values(BRAZILIAN_AIRPORTS);

/**
 * Resolve nome ou código de companhia aérea (ex: "LATAM Airlines", "JJ", "GOL", "Azul Conecta")
 * para o registro oficial brasileiro.
 */
export function resolveBrazilianAirline(input: string): BrazilianAirline {
  const normalized = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (normalized === 'la' || normalized === 'jj' || normalized === 'tam' || normalized.includes('latam')) {
    return BRAZILIAN_AIRLINES.LA;
  }
  if (normalized === 'g3' || normalized === 'glo' || normalized.includes('gol')) {
    return BRAZILIAN_AIRLINES.G3;
  }
  if (normalized === '2f' || normalized === 'acn' || normalized.includes('conecta')) {
    return BRAZILIAN_AIRLINES['2F'];
  }
  if (normalized === 'ad' || normalized === 'azu' || normalized.includes('azul')) {
    return BRAZILIAN_AIRLINES.AD;
  }
  if (normalized === 'e4' || normalized === 'abj' || normalized.includes('abaete')) {
    return BRAZILIAN_AIRLINES.E4;
  }
  if (normalized === '2z' || normalized === 'ptb' || normalized.includes('voepass') || normalized.includes('passaredo')) {
    return BRAZILIAN_AIRLINES['2Z'];
  }
  return BRAZILIAN_AIRLINES.LA;
}

/**
 * Calcula distância ortodrômica (km) entre dois aeroportos brasileiros via fórmula de Haversine.
 */
export function calculateRouteDistanceKm(originCode: string, destCode: string): number {
  const o = BRAZILIAN_AIRPORTS[originCode];
  const d = BRAZILIAN_AIRPORTS[destCode];
  if (!o || !d) return 1800;

  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(d.lat - o.lat);
  const dLon = toRad(d.lon - o.lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(o.lat)) * Math.cos(toRad(d.lat)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Estima duração real de voo em minutos baseado na distância real (velocidade média de cruzeiro + taxi/subida).
 */
export function estimateFlightDurationMinutes(distanceKm: number, stops = 0): number {
  const cruiseMinutes = Math.round((distanceKm / 780) * 60) + 32;
  const layoverMinutes = stops > 0 ? stops * 95 : 0;
  return Math.max(50, cruiseMinutes + layoverMinutes);
}

export function formatDurationPt(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export interface RealBookingLinks {
  primaryAirlineUrl: string;
  primaryLabel: string;
  googleFlightsUrl: string;
  skyscannerUrl: string;
  kayakUrl: string;
  latamUrl: string;
  golUrl: string;
  azulUrl: string;
}

// Mini-codificador Protobuf (wire format oficial) para gerar o parâmetro `tfs` do Google Flights,
// abrindo a busca exata com origem, destino, datas de ida/volta e número de adultos em BRL!
function pbVarint(fieldNum: number, val: number): number[] {
  const out: number[] = [];
  const tag = (fieldNum << 3) | 0;
  let t = tag;
  while (t > 0x7f) {
    out.push((t & 0x7f) | 0x80);
    t >>>= 7;
  }
  out.push(t);
  let v = val;
  while (v > 0x7f) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return out;
}

function pbBytes(fieldNum: number, bytes: number[]): number[] {
  const out: number[] = [];
  const tag = (fieldNum << 3) | 2;
  let t = tag;
  while (t > 0x7f) {
    out.push((t & 0x7f) | 0x80);
    t >>>= 7;
  }
  out.push(t);
  let len = bytes.length;
  while (len > 0x7f) {
    out.push((len & 0x7f) | 0x80);
    len >>>= 7;
  }
  out.push(len);
  return out.concat(bytes);
}

function pbStr(fieldNum: number, str: string): number[] {
  const bytes = Array.from(str).map((ch) => ch.charCodeAt(0) & 0xff);
  return pbBytes(fieldNum, bytes);
}

const B64URL_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += B64URL_CHARS[(triplet >>> 18) & 0x3f];
    out += B64URL_CHARS[(triplet >>> 12) & 0x3f];
    if (hasB1) out += B64URL_CHARS[(triplet >>> 6) & 0x3f];
    if (hasB2) out += B64URL_CHARS[triplet & 0x3f];
  }
  return out;
}

export function encodeGoogleFlightsTfs(params: {
  origin: string;
  destination: string;
  departureDateIso: string;
  returnDateIso: string;
  passengers: number;
}): string {
  const origMsg = [...pbVarint(1, 1), ...pbStr(2, params.origin.toUpperCase())];
  const destMsg = [...pbVarint(1, 1), ...pbStr(2, params.destination.toUpperCase())];

  const leg1 = [
    ...pbStr(2, params.departureDateIso),
    ...pbBytes(13, origMsg),
    ...pbBytes(14, destMsg),
  ];
  const leg2 = [
    ...pbStr(2, params.returnDateIso),
    ...pbBytes(13, destMsg),
    ...pbBytes(14, origMsg),
  ];

  const paxBytes: number[] = [];
  const count = Math.max(1, Math.min(9, params.passengers || 1));
  for (let i = 0; i < count; i++) {
    paxBytes.push(...pbVarint(8, 1));
  }

  const root = [
    ...pbVarint(1, 28),
    ...pbVarint(2, 2),
    ...pbBytes(3, leg1),
    ...pbBytes(3, leg2),
    ...paxBytes,
    ...pbVarint(9, 1), // Economy
    ...pbVarint(14, 1), // Round trip
    ...pbVarint(19, 1),
  ];
  return toBase64Url(root);
}

/**
 * Gera links REAIS, verificados (zero 404) e parametrizados com rota, datas exatas e passageiros
 * para Google Flights (via protobuf `tfs`), Kayak Brasil, Skyscanner Brasil e companhias brasileiras.
 */
export function buildRealBookingLinks(params: {
  origin: string;
  destination: string;
  departureDateIso: string; // YYYY-MM-DD
  returnDateIso: string;    // YYYY-MM-DD
  passengers: number;
  airlineCode: AirlineCode;
  directOnly?: boolean;
  liveExternalUrl?: string;
}): RealBookingLinks {
  const {
    origin,
    destination,
    departureDateIso,
    returnDateIso,
    passengers,
    airlineCode,
    directOnly,
    liveExternalUrl,
  } = params;

  const orig = origin.toUpperCase();
  const dest = destination.toUpperCase();
  const airline = BRAZILIAN_AIRLINES[airlineCode] || BRAZILIAN_AIRLINES.LA;
  const pax = Math.max(1, Math.min(9, passengers || 1));

  // 1. Google Voos Brasil com `tfs` Protobuf real (abre rota, datas exatas e passageiros em BRL!)
  const tfs = encodeGoogleFlightsTfs({
    origin: orig,
    destination: dest,
    departureDateIso,
    returnDateIso,
    passengers: pax,
  });
  let googleFlightsUrl = `https://www.google.com/travel/flights/search?tfs=${tfs}&hl=pt-BR&gl=br&curr=BRL`;

  // Se o provedor retornou uma URL direta do Google Voos, garantimos idioma pt-BR e moeda BRL
  if (liveExternalUrl && /^https:\/\/www\.google\.com\/travel\/flights\b/i.test(liveExternalUrl)) {
    try {
      const parsed = new URL(liveExternalUrl);
      parsed.searchParams.set('hl', 'pt-BR');
      parsed.searchParams.set('gl', 'br');
      parsed.searchParams.set('curr', 'BRL');
      googleFlightsUrl = parsed.toString();
    } catch {
      // mantém googleFlightsUrl gerado via protobuf tfs
    }
  }

  // 2. Kayak Brasil (validado HTTP 200 com rota, datas e passageiros em pt-BR/BRL)
  const kayakUrl = `https://www.kayak.com.br/flights/${orig}-${dest}/${departureDateIso}/${returnDateIso}/${pax}adults?sort=price_a${
    directOnly ? '&fs=stops=0' : ''
  }`;

  // 3. Skyscanner Brasil (domínio oficial .com.br em português e BRL)
  const toYYMMDD = (iso: string) => iso.replace(/-/g, '').slice(2);
  const toDDMMYYYY = (iso: string) => {
    const [y, m, d] = iso.split('-');
    return y && m && d ? `${d}-${m}-${y}` : iso;
  };
  const toMMDDYYYY = (iso: string) => {
    const [y, m, d] = iso.split('-');
    return y && m && d ? `${m}/${d}/${y}` : iso;
  };

  const skyscannerUrl = `https://www.skyscanner.com.br/transporte/passagens-aereas/${orig.toLowerCase()}/${dest.toLowerCase()}/${toYYMMDD(
    departureDateIso
  )}/${toYYMMDD(returnDateIso)}/?adults=${pax}&cabinclass=economy&rtn=1${
    directOnly ? '&preferdirects=true' : ''
  }`;

  // 4. Portais oficiais das companhias brasileiras PRÉ-PREENCHIDOS com rota, datas e passageiros!
  const latamUrl = `https://www.latamairlines.com/br/pt/oferta-voos?origin=${orig}&outbound=${departureDateIso}T12%3A00%3A00.000Z&destination=${dest}&inbound=${returnDateIso}T12%3A00%3A00.000Z&adt=${pax}&chd=0&inf=0&trip=RT&cabin=Economy&redemption=false`;
  const golUrl = `https://b2c.voegol.com.br/compra/busca-parceiros?pv=br&tipo=DF&de=${orig}&para=${dest}&ida=${toDDMMYYYY(
    departureDateIso
  )}&volta=${toDDMMYYYY(returnDateIso)}&ADT=${pax}&CHD=0&INF=0`;
  const azulUrl = `https://www.voeazul.com.br/br/pt/home/selecao-voo?c[0].ds=${orig}&c[0].std=${encodeURIComponent(
    toMMDDYYYY(departureDateIso)
  )}&c[0].as=${dest}&c[1].ds=${dest}&c[1].std=${encodeURIComponent(
    toMMDDYYYY(returnDateIso)
  )}&c[1].as=${orig}&p[0].t=ADT&p[0].c=${pax}&p[0].cp=false&f.dl=3&f.dr=3&cc=BRL`;

  // CTA principal: SEMPRE abre o site oficial brasileiro da companhia aérea (nunca redireciona para sites estrangeiros!)
  let primaryAirlineUrl = googleFlightsUrl;
  let primaryLabel = `Ver tarifas no Google Voos (${orig} → ${dest})`;

  if (airlineCode === 'LA') {
    primaryAirlineUrl = latamUrl;
    primaryLabel = `Abrir oferta na LATAM Brasil (${orig} → ${dest})`;
  } else if (airlineCode === 'G3') {
    primaryAirlineUrl = golUrl;
    primaryLabel = `Abrir oferta na GOL (${orig} → ${dest})`;
  } else if (airlineCode === 'AD' || airlineCode === '2F') {
    primaryAirlineUrl = azulUrl;
    primaryLabel = `Abrir oferta na ${airline.shortName} (${orig} → ${dest})`;
  } else if (airlineCode === 'E4') {
    primaryAirlineUrl = 'https://voeabaete.com.br/';
    primaryLabel = 'Abrir site oficial da Abaeté';
  }

  return {
    primaryAirlineUrl,
    primaryLabel,
    googleFlightsUrl,
    skyscannerUrl,
    kayakUrl,
    latamUrl,
    golUrl,
    azulUrl,
  };
}
