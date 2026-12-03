import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Clock,
  Compass,
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  Plane,
  ShoppingBag,
  Utensils,
  Wine,
} from 'lucide-react';
import {
  ALL_AIRPORT_LIST,
  BRAZILIAN_AIRPORTS,
  calculateRouteDistanceKm,
  estimateFlightDurationMinutes,
  formatDurationPt,
} from '../data/brazilAviation';
import type { DestinationCompleteBundle, MapPoiCategory, MapPoiPin } from '../types/viaia';

interface LiveRouteMapProps {
  originCode: string;
  destinationCodes: string[];
  activeDestinationCode?: string;
  destinationBundle?: DestinationCompleteBundle;
  onSelectDestination?: (code: string) => void;
}

type MapViewMode = 'route' | 'explore';
type TileStyle = 'vector' | 'satellite';
type PoiFilter = 'all' | MapPoiCategory;

const TILE_URLS = {
  light:
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  darkBase:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  darkLabels:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
  satellite:
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  satelliteLabels:
    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
};

const POI_STYLE: Record<MapPoiCategory, { color: string; emoji: string; label: string }> = {
  restaurant: { color: '#f97316', emoji: '🍽️', label: 'Restaurantes' },
  bar: { color: '#a855f7', emoji: '🍹', label: 'Bares' },
  shop: { color: '#10b981', emoji: '🛍️', label: 'Lojas' },
  tourism: { color: '#0ea5e9', emoji: '📸', label: 'Turismo' },
  hotel: { color: '#06b6d4', emoji: '🏨', label: 'Hotéis' },
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Gera uma curva suave geodésica entre origem e destino para desenhar no mapa real.
 */
function buildCurvedLatLngs(
  from: [number, number],
  to: [number, number],
  steps = 36
): [number, number][] {
  const [lat1, lon1] = from;
  const [lat2, lon2] = to;
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;
  const dist = Math.hypot(dLat, dLon) || 1;
  const curve = Math.min(3.2, Math.max(0.6, dist * 0.16));

  // Ponto de controle deslocado suavemente para o lado leste/norte
  const ctrlLat = (lat1 + lat2) / 2 - (dLon / dist) * curve * 0.55;
  const ctrlLon = (lon1 + lon2) / 2 + (dLat / dist) * curve * 0.55;

  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const oneMinus = 1 - t;
    const lat = oneMinus * oneMinus * lat1 + 2 * oneMinus * t * ctrlLat + t * t * lat2;
    const lon = oneMinus * oneMinus * lon1 + 2 * oneMinus * t * ctrlLon + t * t * lon2;
    pts.push([lat, lon]);
  }
  return pts;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const LiveRouteMap: React.FC<LiveRouteMapProps> = ({
  originCode,
  destinationCodes,
  activeDestinationCode,
  destinationBundle,
  onSelectDestination,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const tileLayersRef = useRef<L.TileLayer[]>([]);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  const [viewMode, setViewMode] = useState<MapViewMode>('route');
  const [tileStyle, setTileStyle] = useState<TileStyle>('vector');
  const [poiFilter, setPoiFilter] = useState<PoiFilter>('all');
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'
  );
  const [userGps, setUserGps] = useState<{ lat: number; lon: number; nearestCity: string } | null>(
    null
  );
  const [locating, setLocating] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);

  const resolvedOriginCode = originCode === 'GRU_CGH' ? 'GRU' : originCode;
  const originAp = BRAZILIAN_AIRPORTS[resolvedOriginCode] || BRAZILIAN_AIRPORTS.GRU;

  const validDests = useMemo(
    () =>
      destinationCodes
        .map((c) => BRAZILIAN_AIRPORTS[c])
        .filter((a): a is NonNullable<typeof a> => Boolean(a) && a.code !== originAp.code)
        .slice(0, 4),
    [destinationCodes, originAp.code]
  );

  const primaryDest =
    validDests.find((d) => d.code === activeDestinationCode) || validDests[0] || BRAZILIAN_AIRPORTS.MCZ;

  const hasExplorePins =
    Boolean(destinationBundle?.mapPins && destinationBundle.mapPins.length > 0) &&
    destinationBundle?.destinationCode === primaryDest.code;

  const filteredPins = useMemo<MapPoiPin[]>(() => {
    if (!hasExplorePins || !destinationBundle?.mapPins) return [];
    if (poiFilter === 'all') return destinationBundle.mapPins;
    return destinationBundle.mapPins.filter((p) => p.category === poiFilter);
  }, [hasExplorePins, destinationBundle, poiFilter]);

  const effectiveOriginLat = userGps ? userGps.lat : originAp.lat;
  const effectiveOriginLon = userGps ? userGps.lon : originAp.lon;
  const distKm = userGps
    ? haversineKm(userGps.lat, userGps.lon, primaryDest.lat, primaryDest.lon)
    : calculateRouteDistanceKm(originAp.code, primaryDest.code);
  const estDuration = formatDurationPt(estimateFlightDurationMinutes(distKm, 0));

  // Link real 100% grátis para abrir a rota ou os lugares diretamente no Google Maps
  const googleMapsUrl =
    viewMode === 'explore'
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${
            poiFilter === 'all'
              ? 'restaurantes bares lojas turismo'
              : POI_STYLE[poiFilter].label
          } em ${primaryDest.city} ${primaryDest.state}`
        )}`
      : `https://www.google.com/maps/dir/?api=1&origin=${effectiveOriginLat},${effectiveOriginLon}&destination=${primaryDest.lat},${primaryDest.lon}`;

  // Observar alternância Light / Dark Mode da aplicação para trocar tiles do mapa
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const next =
        document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      setTheme(next);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);

  // Inicializar instância Leaflet uma única vez
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [-14.235, -51.925],
      zoom: 4,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
    });

    map.attributionControl.setPrefix('');
    overlayGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    const resizeTimer = window.setTimeout(() => map.invalidateSize({ animate: false }), 180);

    // Garante que os tiles e pins do Leaflet nunca fiquem desalinhados ou cinzas ao redimensionar
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapInstanceRef.current = null;
      tileLayersRef.current = [];
      overlayGroupRef.current = null;
    };
  }, []);

  // Atualizar camadas de tiles (Esri Street Map / Esri Dark Canvas + Labels / Esri Satélite + Labels — 100% grátis sem API key!)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    tileLayersRef.current.forEach((layer) => map.removeLayer(layer));
    tileLayersRef.current = [];

    if (tileStyle === 'satellite') {
      const base = L.tileLayer(TILE_URLS.satellite, {
        attribution: '© Esri World Imagery',
        maxZoom: 18,
      }).addTo(map);
      const labels = L.tileLayer(TILE_URLS.satelliteLabels, {
        maxZoom: 18,
        opacity: 0.9,
      }).addTo(map);
      tileLayersRef.current = [base, labels];
    } else if (theme === 'dark') {
      const base = L.tileLayer(TILE_URLS.darkBase, {
        attribution: '© Esri Dark Canvas · OpenStreetMap',
        maxZoom: 16,
      }).addTo(map);
      const labels = L.tileLayer(TILE_URLS.darkLabels, {
        maxZoom: 16,
      }).addTo(map);
      tileLayersRef.current = [base, labels];
    } else {
      const base = L.tileLayer(TILE_URLS.light, {
        attribution: '© Esri World Street Map',
        maxZoom: 18,
      }).addTo(map);
      tileLayersRef.current = [base];
    }
  }, [theme, tileStyle]);

  // Desenhar overlays (Rota Aérea Brasil OU Pins de Restaurantes, Bares, Lojas & Turismo)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = overlayGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (viewMode === 'route' || !hasExplorePins) {
      const originLatLng: [number, number] = [effectiveOriginLat, effectiveOriginLon];
      const destLatLng: [number, number] = [primaryDest.lat, primaryDest.lon];
      const curvePts = buildCurvedLatLngs(originLatLng, destLatLng);

      // Rotas secundárias tracejadas
      validDests
        .filter((d) => d.code !== primaryDest.code)
        .forEach((sec) => {
          const secPts = buildCurvedLatLngs(originLatLng, [sec.lat, sec.lon], 24);
          L.polyline(secPts, {
            color: theme === 'dark' ? '#64748b' : '#94a3b8',
            weight: 1.6,
            dashArray: '5, 6',
            opacity: 0.65,
          }).addTo(group);

          const secIcon = L.divIcon({
            className: 'viaia-leaflet-marker',
            html: `<div class="map-sec-chip">${escapeHtml(sec.code)}</div>`,
            iconSize: [38, 20],
            iconAnchor: [19, 10],
          });
          const secMarker = L.marker([sec.lat, sec.lon], { icon: secIcon }).addTo(group);
          secMarker.on('click', () => onSelectDestination?.(sec.code));
        });

      // Aura suave da rota principal
      L.polyline(curvePts, {
        color: '#0ea5e9',
        weight: 7,
        opacity: 0.22,
        lineCap: 'round',
      }).addTo(group);

      // Linha principal luminosa
      L.polyline(curvePts, {
        color: '#0071e3',
        weight: 3,
        opacity: 0.95,
        dashArray: '8, 6',
        lineCap: 'round',
      }).addTo(group);

      // Marcador do avião no ponto médio da rota
      const midIdx = Math.floor(curvePts.length / 2);
      const midPt = curvePts[midIdx];
      const nextPt = curvePts[Math.min(curvePts.length - 1, midIdx + 1)];
      const angleDeg =
        (Math.atan2(nextPt[1] - midPt[1], nextPt[0] - midPt[0]) * 180) / Math.PI;

      const planeIcon = L.divIcon({
        className: 'viaia-leaflet-marker',
        html: `<div class="map-plane-badge" style="transform: rotate(${Math.round(
          angleDeg - 45
        )}deg)">✈️</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      L.marker(midPt, { icon: planeIcon, interactive: false }).addTo(group);

      // Marcador da Origem (ou GPS real do usuário)
      const originLabel = userGps
        ? `📍 Você (${userGps.nearestCity})`
        : originCode === 'GRU_CGH'
        ? 'SP (GRU/CGH)'
        : `${originAp.city} (${originAp.code})`;

      const originIcon = L.divIcon({
        className: 'viaia-leaflet-marker',
        html: `<div class="map-endpoint-chip is-origin"><span class="dot-o"></span>${escapeHtml(
          originLabel
        )}</div>`,
        iconSize: [130, 26],
        iconAnchor: [14, 13],
      });
      L.marker(originLatLng, { icon: originIcon })
        .bindPopup(
          `<div class="viaia-map-popup"><strong>Origem: ${escapeHtml(originLabel)}</strong><br/><span>Distância até ${escapeHtml(
            primaryDest.city
          )}: ${distKm.toLocaleString('pt-BR')} km (~${estDuration})</span></div>`
        )
        .addTo(group);

      // Marcador do Destino
      const destIcon = L.divIcon({
        className: 'viaia-leaflet-marker',
        html: `<div class="map-endpoint-chip is-dest"><span class="dot-d"></span>${escapeHtml(
          primaryDest.city
        )} (${primaryDest.code})</div>`,
        iconSize: [145, 26],
        iconAnchor: [14, 13],
      });
      L.marker(destLatLng, { icon: destIcon })
        .bindPopup(
          `<div class="viaia-map-popup"><strong>${escapeHtml(primaryDest.city)}, ${
            primaryDest.state
          }</strong><br/><span>Aeroporto ${primaryDest.code} · Toque em "Explorar Destino" acima para ver restaurantes, bares, lojas e passeios no mapa!</span></div>`
        )
        .addTo(group);

      const bounds = L.latLngBounds([originLatLng, destLatLng, ...curvePts]);
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 6, animate: true });
    } else {
      // MODO EXPLORAR DESTINO: Zoom nas ruas reais com pins de Restaurantes, Bares, Lojas, Turismo e Hotéis!
      const center = destinationBundle?.mapCenter || { lat: primaryDest.lat, lon: primaryDest.lon };
      const pinBounds: [number, number][] = [];

      filteredPins.forEach((pin) => {
        const st = POI_STYLE[pin.category];
        const pinIcon = L.divIcon({
          className: 'viaia-leaflet-marker',
          html: `<div class="map-poi-pin" style="background:${st.color}" title="${escapeHtml(
            pin.name
          )}"><span>${st.emoji}</span></div>`,
          iconSize: [30, 30],
          iconAnchor: [15, 15],
        });

        const popupHtml = `
          <div class="viaia-map-popup">
            <div class="popup-cat" style="color:${st.color}">${st.emoji} ${st.label}${
          pin.isLiveOsm ? ' · OSM Ao Vivo' : ''
        }</div>
            <strong>${escapeHtml(pin.name)}</strong>
            <div class="popup-sub">${escapeHtml(pin.subtitle)}</div>
            ${pin.priceHint ? `<div class="popup-price">${escapeHtml(pin.priceHint)}</div>` : ''}
            <a href="${pin.mapsUrl}" target="_blank" rel="noopener noreferrer" class="popup-gmaps-link">
              Abrir rota no Google Maps ↗
            </a>
          </div>
        `;

        L.marker([pin.lat, pin.lon], { icon: pinIcon }).bindPopup(popupHtml).addTo(group);
        pinBounds.push([pin.lat, pin.lon]);
      });

      if (pinBounds.length >= 2) {
        map.fitBounds(L.latLngBounds(pinBounds), { padding: [36, 36], maxZoom: 15, animate: true });
      } else {
        map.flyTo([center.lat, center.lon], 13, { duration: 0.7 });
      }
    }
  }, [
    viewMode,
    hasExplorePins,
    filteredPins,
    effectiveOriginLat,
    effectiveOriginLon,
    primaryDest,
    validDests,
    originAp,
    originCode,
    userGps,
    distKm,
    estDuration,
    theme,
    destinationBundle,
    onSelectDestination,
  ]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatusMsg('Geolocalização não suportada neste navegador.');
      return;
    }
    setLocating(true);
    setGpsStatusMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let nearest = ALL_AIRPORT_LIST[0];
        let bestDist = Infinity;
        for (const ap of ALL_AIRPORT_LIST) {
          const d = haversineKm(latitude, longitude, ap.lat, ap.lon);
          if (d < bestDist) {
            bestDist = d;
            nearest = ap;
          }
        }
        setUserGps({ lat: latitude, lon: longitude, nearestCity: nearest.city });
        setViewMode('route');
        setLocating(false);
        setGpsStatusMsg(`GPS ativo perto de ${nearest.city} (${nearest.code})`);
      },
      () => {
        setLocating(false);
        setGpsStatusMsg('Permissão de localização recusada. Usando origem escolhida.');
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  if (validDests.length === 0) return null;

  return (
    <div
      className="route-map-card"
      aria-label={`Mapa interativo de ${originAp.city} para ${primaryDest.city}`}
    >
      {/* Topo com título, modo e KPIs */}
      <div className="route-map-top">
        <div>
          <div className="route-map-kicker">
            <span className="live-pulse-dot" aria-hidden="true" />
            {viewMode === 'route' ? 'Mapa · Rota Aérea' : `Mapa · Turismo & Restaurantes em ${primaryDest.city}`}
          </div>
          <div className="route-map-title">
            {viewMode === 'route' ? (
              <>
                {userGps
                  ? `Sua localização (${userGps.nearestCity})`
                  : originCode === 'GRU_CGH'
                  ? 'São Paulo'
                  : originAp.city}{' '}
                <span className="route-arrow">→</span> {primaryDest.city} ({primaryDest.state})
              </>
            ) : (
              <>
                Restaurantes, Bares, Lojas &amp; Turismo · {primaryDest.city}
              </>
            )}
          </div>
        </div>

        <div className="route-map-kpis">
          <span className="route-kpi-chip">
            <Compass size={12} /> {distKm.toLocaleString('pt-BR')} km
          </span>
          <span className="route-kpi-chip">
            <Clock size={12} /> ~{estDuration}
          </span>
        </div>
      </div>

      {/* Barra Interativa de Controles do Mapa */}
      <div className="map-toolbar">
        <div className="style-switcher" role="tablist" aria-label="Modo do mapa">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'route'}
            className={`style-pill ${viewMode === 'route' ? 'is-active' : ''}`}
            onClick={() => setViewMode('route')}
          >
            <Plane size={12} /> Rota do Voo
          </button>
          {hasExplorePins && (
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'explore'}
              className={`style-pill ${viewMode === 'explore' ? 'is-active' : ''}`}
              onClick={() => setViewMode('explore')}
            >
              <MapPin size={12} /> Lugares &amp; Restaurantes ({destinationBundle?.mapPins.length})
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`mini-pill ${userGps ? 'is-selected-pill' : ''}`}
            onClick={handleUseMyLocation}
            disabled={locating}
            title="Usar GPS do aparelho (grátis)"
          >
            <LocateFixed size={12} />
            {locating ? 'Localizando...' : userGps ? 'GPS ativo' : 'Minha localização'}
          </button>

          <button
            type="button"
            className={`mini-pill ${tileStyle === 'satellite' ? 'is-selected-pill' : ''}`}
            onClick={() => setTileStyle((prev) => (prev === 'vector' ? 'satellite' : 'vector'))}
            title="Alternar entre Mapa e Satélite real"
          >
            <Layers size={12} />
            {tileStyle === 'satellite' ? 'Mapa' : 'Satélite'}
          </button>

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mini-pill"
            title="Abrir diretamente no aplicativo Google Maps (sem custo)"
          >
            Google Maps <ExternalLink size={11} />
          </a>
        </div>
      </div>

      {gpsStatusMsg && <div className="map-gps-note">{gpsStatusMsg}</div>}

      {/* Filtros de Categoria no Modo Explorar Destino */}
      {viewMode === 'explore' && hasExplorePins && (
        <div className="map-poi-filters" role="group" aria-label="Filtrar locais no mapa">
          <button
            type="button"
            className={`mini-pill ${poiFilter === 'all' ? 'is-selected-pill' : ''}`}
            onClick={() => setPoiFilter('all')}
          >
            Todos ({destinationBundle?.mapPins.length})
          </button>
          <button
            type="button"
            className={`mini-pill ${poiFilter === 'restaurant' ? 'is-selected-pill' : ''}`}
            onClick={() => setPoiFilter('restaurant')}
          >
            <Utensils size={11} /> Restaurantes
          </button>
          <button
            type="button"
            className={`mini-pill ${poiFilter === 'bar' ? 'is-selected-pill' : ''}`}
            onClick={() => setPoiFilter('bar')}
          >
            <Wine size={11} /> Bares
          </button>
          <button
            type="button"
            className={`mini-pill ${poiFilter === 'shop' ? 'is-selected-pill' : ''}`}
            onClick={() => setPoiFilter('shop')}
          >
            <ShoppingBag size={11} /> Lojas
          </button>
          <button
            type="button"
            className={`mini-pill ${poiFilter === 'tourism' ? 'is-selected-pill' : ''}`}
            onClick={() => setPoiFilter('tourism')}
          >
            <MapPin size={11} /> Turismo
          </button>
        </div>
      )}

      {/* Container do Mapa Real Interativo (Leaflet + CARTO / OpenStreetMap / Esri) */}
      <div className="real-leaflet-shell">
        <div ref={mapContainerRef} className="real-leaflet-canvas" />
      </div>

      {/* Seletor rápido caso haja múltiplos destinos na rota */}
      {validDests.length > 1 && onSelectDestination && (
        <div className="route-dest-switcher">
          <span className="route-switcher-label">
            <Navigation size={12} /> Visualizar rota:
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {validDests.map((d) => (
              <button
                key={d.code}
                type="button"
                className={`mini-pill ${d.code === primaryDest.code ? 'is-active' : ''}`}
                onClick={() => {
                  onSelectDestination(d.code);
                  setViewMode('route');
                }}
              >
                <Plane size={11} /> {d.city}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
