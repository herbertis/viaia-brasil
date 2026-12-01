import React, { useMemo, useState } from 'react';
import {
  Armchair,
  Building2,
  Calculator,
  Check,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Copy,
  Droplets,
  ExternalLink,
  MapPin,
  Plus,
  ShieldCheck,
  Star,
  Sun,
  Ticket,
  Utensils,
  Wind,
  Wine,
} from 'lucide-react';
import type { AirlineCode } from '../data/brazilAviation';
import type { SeatDetail } from '../data/aircraftSeats';
import type { DestinationCompleteBundle } from '../types/viaia';
import { SeatAdvisorMap } from './SeatAdvisorMap';

interface DestinationExperienceCardProps {
  bundle: DestinationCompleteBundle;
  airlineCode?: AirlineCode;
}

type BundleTab = 'pacote' | 'assentos' | 'roteiro' | 'gastronomia' | 'passeios' | 'clima';
type TravelStyle = 'economic' | 'balanced' | 'premium';
type GastroFilter = 'all' | 'restaurants' | 'bars';

function renderWeatherIcon(icon: 'sun' | 'partly' | 'cloud' | 'rain' | 'storm', size = 20) {
  switch (icon) {
    case 'sun':
      return <Sun size={size} style={{ color: '#f59e0b' }} />;
    case 'partly':
      return <CloudSun size={size} style={{ color: '#f59e0b' }} />;
    case 'cloud':
      return <Cloud size={size} style={{ color: 'var(--text-muted)' }} />;
    case 'rain':
      return <CloudRain size={size} style={{ color: 'var(--accent-primary)' }} />;
    case 'storm':
      return <CloudLightning size={size} style={{ color: '#8b5cf6' }} />;
  }
}

export const DestinationExperienceCard: React.FC<DestinationExperienceCardProps> = ({
  bundle,
  airlineCode = 'LA',
}) => {
  const [activeTab, setActiveTab] = useState<BundleTab>('pacote');
  const [travelStyle, setTravelStyle] = useState<TravelStyle>('balanced');
  const [gastroFilter, setGastroFilter] = useState<GastroFilter>('all');
  const [copiedPlan, setCopiedPlan] = useState(false);

  // Estado interativo: usuário monta o próprio plano dentro da ViaIA!
  const [selectedHotelIndex, setSelectedHotelIndex] = useState<number>(() =>
    Math.min(1, Math.max(0, bundle.hotels.length - 1))
  );
  const [selectedSeat, setSelectedSeat] = useState<SeatDetail | null>(null);
  const [selectedTourIds, setSelectedTourIds] = useState<string[]>(() =>
    (bundle.tours || []).filter((t) => t.includedByDefault).map((t) => t.id)
  );
  const [selectedDiningIds, setSelectedDiningIds] = useState<string[]>(() => [
    ...(bundle.restaurants || []).slice(0, 2).map((r) => r.id),
    ...(bundle.bars || []).slice(0, 1).map((b) => b.id),
  ]);

  const selectedHotel = bundle.hotels[selectedHotelIndex] || bundle.hotels[0];

  const handleStyleChange = (style: TravelStyle) => {
    setTravelStyle(style);
    if (bundle.hotels.length >= 3) {
      if (style === 'premium') setSelectedHotelIndex(0);
      else if (style === 'balanced') setSelectedHotelIndex(1);
      else setSelectedHotelIndex(2);
    }
  };

  const toggleTour = (id: string) => {
    setSelectedTourIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleDining = (id: string) => {
    setSelectedDiningIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // Cálculo em tempo real do Orçamento Completo da Viagem
  const liveBudget = useMemo(() => {
    const pax = bundle.passengers || 2;
    const nights = bundle.nights || 5;
    const flightPerPerson = bundle.flightPlusHotelEstimate?.flightPerPerson || 0;
    const flightTotal = flightPerPerson * pax;
    const hotelTotal = selectedHotel ? selectedHotel.totalStayPrice : 0;
    const seatTotal = selectedSeat ? selectedSeat.feePerSegment * 2 * pax : 0;

    const foodPerDay =
      travelStyle === 'economic'
        ? bundle.budgetDefaults.foodEconomicPerDay
        : travelStyle === 'premium'
        ? bundle.budgetDefaults.foodPremiumPerDay
        : bundle.budgetDefaults.foodBalancedPerDay;

    const diningTotal = foodPerDay * nights * pax;

    const toursPerPerson = (bundle.tours || [])
      .filter((t) => selectedTourIds.includes(t.id))
      .reduce((acc, t) => acc + t.pricePerPerson, 0);
    const toursTotal = toursPerPerson * pax;

    const transportTotal = bundle.budgetDefaults.localTransportPerDay * nights;
    const grandTotal = flightTotal + hotelTotal + seatTotal + diningTotal + toursTotal + transportTotal;
    const perPerson = Math.round(grandTotal / pax);

    return {
      flightTotal,
      hotelTotal,
      seatTotal,
      diningTotal,
      toursTotal,
      transportTotal,
      grandTotal,
      perPerson,
    };
  }, [bundle, selectedHotel, selectedSeat, travelStyle, selectedTourIds]);

  const handleCopyItinerary = async () => {
    const chosenTours = (bundle.tours || [])
      .filter((t) => selectedTourIds.includes(t.id))
      .map((t) => `- ${t.name} (R$ ${t.pricePerPerson}/pessoa)`)
      .join('\n');

    const itineraryLines = bundle.itinerary
      .map(
        (d) =>
          `Dia ${d.day} (${d.title} · ~R$ ${d.estimatedDayCostPerPerson}/pessoa):\n  Manhã: ${d.morning}\n  Tarde: ${d.afternoon}\n  Noite: ${d.evening}`
      )
      .join('\n\n');

    const text = `✈️ Meu Plano ViaIA — ${bundle.city}/${bundle.state} (${bundle.nights} noites · ${bundle.passengers} adultos)
📅 Datas: ${bundle.checkInIso} a ${bundle.checkOutIso}
🏨 Hotel escolhido: ${selectedHotel?.name || '-'} (R$ ${liveBudget.hotelTotal.toLocaleString('pt-BR')})
💺 Assento preferido: ${selectedSeat ? `${selectedSeat.seatId} (${selectedSeat.zoneLabel})` : 'A definir no check-in'}
💰 Total aproximado da viagem: R$ ${liveBudget.grandTotal.toLocaleString('pt-BR')} (~R$ ${liveBudget.perPerson.toLocaleString('pt-BR')}/pessoa)

🎟️ Passeios incluídos:
${chosenTours || '- Nenhum selecionado ainda'}

🗺️ Roteiro Completo:
${itineraryLines}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedPlan(true);
      setTimeout(() => setCopiedPlan(false), 2600);
    } catch {
      setCopiedPlan(false);
    }
  };

  return (
    <section className="dest-exp-card" aria-label={`Estúdio interativo da viagem para ${bundle.city}`}>
      {/* Cabeçalho compacto + Clima ao vivo */}
      <div className="dest-exp-header">
        <div>
          <div className="dest-exp-kicker">
            Estúdio da Viagem · {bundle.city}, {bundle.state}
          </div>
          <div className="dest-exp-sub">
            {bundle.nights} noites · {bundle.passengers}{' '}
            {bundle.passengers === 1 ? 'adulto' : 'adultos'} ({bundle.checkInIso} → {bundle.checkOutIso})
          </div>
        </div>

        <button
          type="button"
          className="weather-mini-pill"
          onClick={() => setActiveTab('clima')}
          title="Ver clima ao vivo e segurança"
        >
          {renderWeatherIcon(bundle.weather.icon, 16)}
          <strong>{bundle.weather.temperatureNow}°C</strong>
          <span className="weather-mini-cond">{bundle.weather.condition}</span>
        </button>
      </div>

      {/* 6 Abas Interativas em Pílula (Scroll horizontal suave no celular) */}
      <div className="dest-exp-tabs" role="tablist" aria-label="Planejamento interativo do destino">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pacote'}
          className={`dest-tab-pill ${activeTab === 'pacote' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('pacote')}
        >
          <Building2 size={14} /> Voo + Hotel
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'assentos'}
          className={`dest-tab-pill ${activeTab === 'assentos' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('assentos')}
        >
          <Armchair size={14} /> Assentos {selectedSeat ? `(${selectedSeat.seatId})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'roteiro'}
          className={`dest-tab-pill ${activeTab === 'roteiro' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('roteiro')}
        >
          <Calculator size={14} /> Roteiro &amp; Gastos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'gastronomia'}
          className={`dest-tab-pill ${activeTab === 'gastronomia' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('gastronomia')}
        >
          <Utensils size={14} /> Restaurantes &amp; Bares
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'passeios'}
          className={`dest-tab-pill ${activeTab === 'passeios' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('passeios')}
        >
          <Ticket size={14} /> Passeios &amp; Ofertas ({selectedTourIds.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'clima'}
          className={`dest-tab-pill ${activeTab === 'clima' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('clima')}
        >
          <ShieldCheck size={14} /> Clima &amp; Segurança
        </button>
      </div>

      {/* =================================================================== */}
      {/* ABA 1: VOO + HOTEL (SELEÇÃO INTERATIVA / BUSCA AO VIVO)             */}
      {/* =================================================================== */}
      {activeTab === 'pacote' && (
        <div className="dest-tab-body">
          {selectedHotel ? (
            <div className="package-banner">
              <div>
                <div className="package-banner-label">
                  {liveBudget.flightTotal > 0
                    ? `Pacote Voo + ${bundle.nights} noites (${selectedHotel.name})`
                    : `Hospedagem · ${bundle.nights} noites (${selectedHotel.name})`}
                </div>
                <div className="package-banner-price">
                  R${' '}
                  {Math.round(
                    (liveBudget.flightTotal + liveBudget.hotelTotal) / bundle.passengers
                  ).toLocaleString('pt-BR')}
                  <span>
                    {' '}
                    / pessoa ({liveBudget.flightTotal > 0 ? 'voo + hotel' : 'hotel · confira voo acima'})
                  </span>
                </div>
              </div>
              <div className="package-banner-total">
                <span>
                  {liveBudget.flightTotal > 0
                    ? 'Viagem completa c/ gastos locais'
                    : 'Hotel + gastos locais estimados'}
                </span>
                <strong>~R$ {liveBudget.perPerson.toLocaleString('pt-BR')} / pessoa</strong>
              </div>
            </div>
          ) : (
            <div className="package-banner">
              <div>
                <div className="package-banner-label">
                  Hospedagem em tempo real · {bundle.city}, {bundle.state}
                </div>
                <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  Compare disponibilidade e diárias atualizadas de{' '}
                  <strong>{bundle.checkInIso}</strong> a <strong>{bundle.checkOutIso}</strong> (
                  {bundle.passengers} {bundle.passengers === 1 ? 'adulto' : 'adultos'}) nos portais
                  abaixo:
                </div>
              </div>
            </div>
          )}

          {bundle.hotels.length > 0 ? (
            <div className="hotel-cards-list">
              {bundle.hotels.map((hotel, idx) => {
                const isSelected = idx === selectedHotelIndex;
                return (
                  <div
                    key={hotel.id}
                    className={`hotel-row-card ${isSelected ? 'is-selected-item' : ''}`}
                  >
                    <div className="hotel-row-left">
                      <div className="hotel-name-line">
                        <strong>{hotel.name}</strong>
                        <span className="hotel-rating">
                          <Star size={11} fill="currentColor" /> {hotel.rating}
                        </span>
                        {hotel.isLivePrice && (
                          <span className="badge badge-success" style={{ fontSize: '0.66rem' }}>
                            Ao vivo
                          </span>
                        )}
                      </div>
                      <div className="hotel-sub">
                        {hotel.neighborhood} · {hotel.category}
                      </div>
                      <div className="hotel-amenities">
                        {hotel.amenities.map((a) => (
                          <span key={a} className="amenity-tag">
                            {a}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="hotel-row-right">
                      <div className="hotel-price-night">
                        {hotel.isLivePrice ? '' : '~'}R$ {hotel.pricePerNight.toLocaleString('pt-BR')}
                        <span>/noite</span>
                      </div>
                      <div className="hotel-price-total">
                        {hotel.isLivePrice ? '' : '~'}R$ {hotel.totalStayPrice.toLocaleString('pt-BR')} ({hotel.nights} noites)
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.2rem' }}>
                        <button
                          type="button"
                          className={`mini-pill ${isSelected ? 'is-selected-pill' : ''}`}
                          onClick={() => setSelectedHotelIndex(idx)}
                        >
                          {isSelected ? (
                            <>
                              <Check size={11} /> No plano
                            </>
                          ) : (
                            'Selecionar'
                          )}
                        </button>
                        <a
                          href={hotel.bookingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mini-pill"
                        >
                          Reservar <ExternalLink size={11} />
                        </a>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            (() => {
              const osmHotels = (bundle.mapPins || []).filter((p) => p.category === 'hotel');
              if (osmHotels.length === 0) return null;
              return (
                <div className="hotel-cards-list">
                  {osmHotels.slice(0, 4).map((h) => (
                    <div key={h.id} className="hotel-row-card">
                      <div className="hotel-row-left">
                        <div className="hotel-name-line">
                          <strong>{h.name}</strong>
                          <span className="badge badge-accent" style={{ fontSize: '0.66rem' }}>
                            OSM Real
                          </span>
                        </div>
                        <div className="hotel-sub">{h.subtitle}</div>
                      </div>
                      <div className="hotel-row-right">
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <a
                            href={h.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mini-pill"
                          >
                            Ver no Mapa <ExternalLink size={11} />
                          </a>
                          <a
                            href={bundle.hotelLinks.bookingUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mini-pill is-selected-pill"
                          >
                            Ver diária real <ExternalLink size={11} />
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()
          )}

          <div className="hotel-portals-bar">
            <span className="hotel-portals-label">Comparar hotéis ao vivo:</span>
            <a href={bundle.hotelLinks.bookingUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              Booking.com <ExternalLink size={11} />
            </a>
            <a href={bundle.hotelLinks.googleHotelsUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              Google Hotels <ExternalLink size={11} />
            </a>
            <a href={bundle.hotelLinks.airbnbUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              Airbnb <ExternalLink size={11} />
            </a>
            <a href={bundle.hotelLinks.hoteisComUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              Hoteis.com <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ABA 2: MELHORES ASSENTOS DO VOO (MAPA INTERATIVO)                   */}
      {/* =================================================================== */}
      {activeTab === 'assentos' && (
        <div className="dest-tab-body">
          <SeatAdvisorMap
            defaultAirlineCode={airlineCode}
            destinationCity={bundle.city}
            selectedSeat={selectedSeat}
            onSelectSeat={(seat) => setSelectedSeat(seat)}
          />
        </div>
      )}

      {/* =================================================================== */}
      {/* ABA 3: ROTEIRO COMPLETO + CALCULADORA INTERATIVA DE GASTOS          */}
      {/* =================================================================== */}
      {activeTab === 'roteiro' && (
        <div className="dest-tab-body" style={{ gap: '1rem' }}>
          {/* Seletor Interativo de Estilo da Viagem */}
          <div className="budget-planner-box">
            <div className="budget-header-row">
              <div>
                <div className="section-mini-title" style={{ marginBottom: '0.15rem' }}>
                  <Calculator size={14} /> Simulador de Gastos Totais da Viagem
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Ajuste o estilo ou marque passeios/hotéis para recalcular na hora
                </div>
              </div>

              <div className="style-switcher" role="group" aria-label="Estilo de viagem">
                <button
                  type="button"
                  className={`style-pill ${travelStyle === 'economic' ? 'is-active' : ''}`}
                  onClick={() => handleStyleChange('economic')}
                >
                  Econômico
                </button>
                <button
                  type="button"
                  className={`style-pill ${travelStyle === 'balanced' ? 'is-active' : ''}`}
                  onClick={() => handleStyleChange('balanced')}
                >
                  Equilibrado
                </button>
                <button
                  type="button"
                  className={`style-pill ${travelStyle === 'premium' ? 'is-active' : ''}`}
                  onClick={() => handleStyleChange('premium')}
                >
                  Conforto
                </button>
              </div>
            </div>

            {/* Barras Proporcionais de Gastos */}
            <div className="budget-bars-list">
              {[
                ...(liveBudget.flightTotal > 0
                  ? [{ label: `Passagens ao vivo (${bundle.passengers}x)`, value: liveBudget.flightTotal, color: '#0071e3' }]
                  : []),
                ...(liveBudget.hotelTotal > 0
                  ? [{ label: `Hospedagem (${bundle.nights} noites)`, value: liveBudget.hotelTotal, color: '#0ea5e9' }]
                  : []),
                { label: 'Restaurantes & Bares (média local)', value: liveBudget.diningTotal, color: '#14b8a6' },
                ...(liveBudget.toursTotal > 0
                  ? [{ label: `Passeios incluídos (${selectedTourIds.length})`, value: liveBudget.toursTotal, color: '#f59e0b' }]
                  : []),
                { label: 'Uber / Transporte local', value: liveBudget.transportTotal, color: '#8b5cf6' },
                ...(liveBudget.seatTotal > 0
                  ? [{ label: `Assento ${selectedSeat?.seatId} (ida/volta)`, value: liveBudget.seatTotal, color: '#ec4899' }]
                  : []),
              ].map((row) => {
                const pct =
                  liveBudget.grandTotal > 0
                    ? Math.max(4, Math.round((row.value / liveBudget.grandTotal) * 100))
                    : 0;
                return (
                  <div key={row.label} className="budget-bar-item">
                    <div className="budget-bar-meta">
                      <span>{row.label}</span>
                      <strong>R$ {row.value.toLocaleString('pt-BR')}</strong>
                    </div>
                    <div className="carrier-bar-track">
                      <div
                        className="carrier-bar-fill"
                        style={{ width: `${pct}%`, backgroundColor: row.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="budget-total-footer">
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {liveBudget.flightTotal > 0 && liveBudget.hotelTotal > 0
                    ? `Total aproximado (${bundle.passengers} ${bundle.passengers === 1 ? 'adulto' : 'adultos'} · ${bundle.nights} noites)`
                    : `Estimativa de gastos locais (${bundle.passengers} ${bundle.passengers === 1 ? 'adulto' : 'adultos'} · ${bundle.nights} noites · passagens/hotel consultados ao vivo)`}
                </span>
                <div className="budget-grand-number">
                  R$ {liveBudget.grandTotal.toLocaleString('pt-BR')}
                  <span> (~R$ {liveBudget.perPerson.toLocaleString('pt-BR')} / pessoa)</span>
                </div>
              </div>

              <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyItinerary}>
                {copiedPlan ? (
                  <>
                    <Check size={14} /> Copiado!
                  </>
                ) : (
                  <>
                    <Copy size={14} /> Copiar roteiro
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Roteiro Dia a Dia com Gasto Estimado/Dia */}
          <div>
            <div className="section-mini-title">
              <Compass size={14} /> Roteiro Completo Dia a Dia em {bundle.city}
            </div>
            <div className="itinerary-timeline">
              {bundle.itinerary.map((item) => (
                <div key={item.day} className="itinerary-day-card">
                  <div className="itinerary-day-head" style={{ justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span className="day-badge">Dia {item.day}</span>
                      <strong>{item.title}</strong>
                    </div>
                    <span className="day-cost-pill">
                      ~R$ {item.estimatedDayCostPerPerson}/pessoa
                    </span>
                  </div>
                  <div className="itinerary-periods">
                    <div>
                      <span className="period-tag">Manhã</span> {item.morning}
                    </div>
                    <div>
                      <span className="period-tag">Tarde</span> {item.afternoon}
                    </div>
                    <div>
                      <span className="period-tag">Noite</span> {item.evening}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ABA 4: RESTAURANTES & BARES (API OPENSTREETMAP AO VIVO + VALORES)   */}
      {/* =================================================================== */}
      {activeTab === 'gastronomia' && (
        <div className="dest-tab-body">
          <div className="gastro-filter-bar">
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`style-pill ${gastroFilter === 'all' ? 'is-active' : ''}`}
                onClick={() => setGastroFilter('all')}
              >
                Todos ({bundle.restaurants.length + bundle.bars.length})
              </button>
              <button
                type="button"
                className={`style-pill ${gastroFilter === 'restaurants' ? 'is-active' : ''}`}
                onClick={() => setGastroFilter('restaurants')}
              >
                <Utensils size={12} /> Restaurantes ({bundle.restaurants.length})
              </button>
              <button
                type="button"
                className={`style-pill ${gastroFilter === 'bars' ? 'is-active' : ''}`}
                onClick={() => setGastroFilter('bars')}
              >
                <Wine size={12} /> Bares &amp; Rooftops ({bundle.bars.length})
              </button>
            </div>
            <span className="badge badge-success" style={{ fontSize: '0.68rem' }}>
              {bundle.livePlacesInfo.sourceLabel}
            </span>
          </div>

          {bundle.restaurants.length === 0 && bundle.bars.length === 0 && (
            <div className="sheet-surface" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Os restaurantes e bares reais de {bundle.city} aparecem ao vivo quando o OpenStreetMap
              responde ou diretamente nos links abaixo (Tripadvisor e Google Maps).
            </div>
          )}

          {(gastroFilter === 'all' || gastroFilter === 'restaurants') && bundle.restaurants.length > 0 && (
            <div className="restaurants-list">
              {bundle.restaurants.map((rest) => {
                const isAdded = selectedDiningIds.includes(rest.id);
                return (
                  <div key={rest.id} className={`restaurant-row ${isAdded ? 'is-selected-item' : ''}`}>
                    <div className="restaurant-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <strong>{rest.name}</strong>
                        {rest.isLiveOsm && <span className="badge badge-accent">OSM Ao Vivo</span>}
                      </div>
                      <span className="price-tier-pill">
                        ~R$ {rest.avgSpendPerPerson}/pessoa · {rest.priceTier}
                      </span>
                    </div>
                    <div className="restaurant-meta">
                      {rest.cuisine} · {rest.neighborhood}
                    </div>
                    <p className="restaurant-highlight">{rest.highlight}</p>
                    {rest.dealNote && <div className="deal-inline-tag">💡 {rest.dealNote}</div>}

                    <div className="spot-actions-row">
                      <button
                        type="button"
                        className={`mini-pill ${isAdded ? 'is-selected-pill' : ''}`}
                        onClick={() => toggleDining(rest.id)}
                      >
                        {isAdded ? (
                          <>
                            <Check size={11} /> Salvo no roteiro
                          </>
                        ) : (
                          <>
                            <Plus size={11} /> Salvar no roteiro
                          </>
                        )}
                      </button>
                      <a href={rest.mapsUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
                        Mapa &amp; Cardápio <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(gastroFilter === 'all' || gastroFilter === 'bars') && bundle.bars.length > 0 && (
            <div className="restaurants-list">
              {bundle.bars.map((bar) => {
                const isAdded = selectedDiningIds.includes(bar.id);
                return (
                  <div key={bar.id} className={`restaurant-row ${isAdded ? 'is-selected-item' : ''}`}>
                    <div className="restaurant-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <strong>
                          <Wine size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '0.25rem', color: 'var(--accent-primary)' }} />
                          {bar.name}
                        </strong>
                        {bar.isLiveOsm && <span className="badge badge-accent">OSM Ao Vivo</span>}
                      </div>
                      <span className="price-tier-pill">~R$ {bar.avgSpendPerPerson}/pessoa</span>
                    </div>
                    <div className="restaurant-meta">
                      {bar.style} · {bar.neighborhood}
                    </div>
                    <p className="restaurant-highlight">{bar.highlight}</p>
                    {bar.happyHourNote && (
                      <div className="deal-inline-tag">🍹 {bar.happyHourNote}</div>
                    )}

                    <div className="spot-actions-row">
                      <button
                        type="button"
                        className={`mini-pill ${isAdded ? 'is-selected-pill' : ''}`}
                        onClick={() => toggleDining(bar.id)}
                      >
                        {isAdded ? (
                          <>
                            <Check size={11} /> Salvo no roteiro
                          </>
                        ) : (
                          <>
                            <Plus size={11} /> Salvar no roteiro
                          </>
                        )}
                      </button>
                      <a href={bar.mapsUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
                        Ver no Mapa <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="hotel-portals-bar">
            <span className="hotel-portals-label">Explorar mais ofertas ao vivo:</span>
            <a href={bundle.dealsLinks.tripadvisorRestaurantsUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              Tripadvisor Restaurantes <ExternalLink size={11} />
            </a>
            <a href={bundle.dealsLinks.googleMapsBarsUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              Google Maps Bares <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ABA 5: PASSEIOS & OFERTAS DE TURISMO (INTERATIVO + PREÇOS BRL)      */}
      {/* =================================================================== */}
      {activeTab === 'passeios' && (
        <div className="dest-tab-body">
          {bundle.tours.length === 0 ? (
            <div className="sheet-surface" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Consulte ingressos e passeios com disponibilidade em tempo real em {bundle.city} nos
              portais oficiais abaixo (Civitatis Brasil e GetYourGuide).
            </div>
          ) : (
          <div className="restaurants-list">
            {bundle.tours.map((tour) => {
              const isIncluded = selectedTourIds.includes(tour.id);
              return (
                <div key={tour.id} className={`tour-row-card ${isIncluded ? 'is-selected-item' : ''}`}>
                  <div className="tour-row-main">
                    <div className="restaurant-head">
                      <strong>{tour.name}</strong>
                      {tour.discountBadge && (
                        <span className="badge badge-success">{tour.discountBadge}</span>
                      )}
                    </div>
                    <div className="restaurant-meta">
                      {tour.category} · Duração: {tour.duration} · {tour.providerLabel}
                    </div>
                    <p className="restaurant-highlight">{tour.highlight}</p>

                    <div className="spot-actions-row">
                      <button
                        type="button"
                        className={`mini-pill ${isIncluded ? 'is-selected-pill' : ''}`}
                        onClick={() => toggleTour(tour.id)}
                      >
                        {isIncluded ? (
                          <>
                            <Check size={11} /> Incluído no orçamento
                          </>
                        ) : (
                          <>
                            <Plus size={11} /> Adicionar (+R$ {tour.pricePerPerson * bundle.passengers})
                          </>
                        )}
                      </button>
                      <a href={tour.bookingUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
                        Ver oferta ao vivo <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>

                  <div className="tour-price-col">
                    {tour.originalPricePerPerson && (
                      <span className="tour-old-price">
                        R$ {tour.originalPricePerPerson}
                      </span>
                    )}
                    <div className="hotel-price-night">
                      R$ {tour.pricePerPerson}
                      <span>/pessoa</span>
                    </div>
                    <div className="hotel-price-total">
                      R$ {(tour.pricePerPerson * bundle.passengers).toLocaleString('pt-BR')} ({bundle.passengers}x)
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          )}

          <div>
            <div className="section-mini-title">
              <MapPin size={14} /> Dicas gratuitas &amp; lugares imperdíveis
            </div>
            <div className="spots-grid">
              {bundle.topAttractions.map((spot) => (
                <div key={spot.name} className="spot-mini-card">
                  <strong>{spot.name}</strong>
                  <p>{spot.tip}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="hotel-portals-bar">
            <span className="hotel-portals-label">Portais de ingressos e passeios em R$:</span>
            <a href={bundle.dealsLinks.civitatisUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              Civitatis Brasil <ExternalLink size={11} />
            </a>
            <a href={bundle.dealsLinks.getYourGuideUrl} target="_blank" rel="noopener noreferrer" className="mini-pill">
              GetYourGuide <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ABA 6: CLIMA AO VIVO (OPEN-METEO) & SEGURANÇA                       */}
      {/* =================================================================== */}
      {activeTab === 'clima' && (
        <div className="dest-tab-body" style={{ gap: '1rem' }}>
          <div className="weather-now-hero">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
              {renderWeatherIcon(bundle.weather.icon, 36)}
              <div>
                <div className="weather-big-temp">{bundle.weather.temperatureNow}°C</div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  {bundle.weather.condition} em {bundle.weather.city} · Sensação{' '}
                  {bundle.weather.feelsLike}°C
                </div>
              </div>
            </div>

            <div className="weather-stats-row">
              <span className="route-kpi-chip">
                <Droplets size={12} /> {bundle.weather.humidityPct}% umidade
              </span>
              <span className="route-kpi-chip">
                <Wind size={12} /> {bundle.weather.windKmh} km/h
              </span>
              {bundle.weather.isLive && <span className="badge badge-success">Ao vivo</span>}
            </div>
          </div>

          <div className="weather-forecast-grid">
            {bundle.weather.forecast.map((day, idx) => (
              <div key={idx} className="weather-day-tile">
                <span className="weather-day-name">{day.weekday}</span>
                {renderWeatherIcon(day.icon, 20)}
                <div className="weather-day-temps">
                  <strong>{day.tempMax}°</strong>
                  <span>{day.tempMin}°</span>
                </div>
                <span className="weather-day-rain">{day.rainChancePct}% chuva</span>
              </div>
            ))}
          </div>

          <div className="safety-hero">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700, fontSize: '0.92rem' }}>
                <ShieldCheck size={17} style={{ color: 'var(--accent-primary)' }} />
                Segurança em {bundle.city}
              </span>
              <span
                className={`badge ${
                  bundle.safety.level === 'Tranquilo' ? 'badge-success' : 'badge-warning'
                }`}
              >
                {bundle.safety.level}
              </span>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
              {bundle.safety.summary}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.55rem' }}>
              {bundle.safety.safeNeighborhoods.map((nb) => (
                <span key={nb} className="badge badge-accent">
                  {nb}
                </span>
              ))}
            </div>
            <ul className="safety-tips-list" style={{ marginTop: '0.65rem' }}>
              {bundle.safety.practicalTips.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
            <div className="safety-emergency-note" style={{ marginTop: '0.65rem' }}>
              {bundle.safety.emergencyNote}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* BARRA INTERATIVA "MEU PLANO AO VIVO" + AÇÕES RÁPIDAS NA VIAIA       */}
      {/* =================================================================== */}
      <div className="live-plan-footer">
        <div className="live-plan-summary">
          <div>
            <div className="live-plan-label">
              Seu plano personalizado · {selectedHotel?.category}
              {selectedSeat ? ` · Assento ${selectedSeat.seatId}` : ''} · {selectedTourIds.length}{' '}
              passeios
            </div>
            <div className="live-plan-total">
              Estimativa completa: <strong>R$ {liveBudget.grandTotal.toLocaleString('pt-BR')}</strong>{' '}
              <span>(~R$ {liveBudget.perPerson.toLocaleString('pt-BR')}/pessoa)</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setActiveTab('roteiro')}
          >
            <Calculator size={13} /> Detalhar gastos
          </button>
        </div>
      </div>
    </section>
  );
};
