import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation, Search, Loader2, ExternalLink, Link2 } from 'lucide-react';
import {
  DEFAULT_MAP_CENTER,
  isValidCoords,
  resolveGoogleMapsCoords,
  searchAddressNominatim,
  reverseGeocodeNominatim,
  buildGoogleMapsPinUrl
} from '../lib/locationMaps';

let leafletLoadPromise = null;

function ensureLeafletLoaded() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise((resolve, reject) => {
    if (!document.getElementById('ecukur-leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'ecukur-leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById('ecukur-leaflet-js');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.L));
      existingScript.addEventListener('error', reject);
      return;
    }

    const script = document.createElement('script');
    script.id = 'ecukur-leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      if (window.L) resolve(window.L);
      else reject(new Error('Leaflet failed to initialize'));
    };
    script.onerror = () => reject(new Error('Failed to load Leaflet CDN'));
    document.head.appendChild(script);
  });

  return leafletLoadPromise;
}

/**
 * Komponen Pemilih Titik Peta Interaktif 100% Gratis (OpenStreetMap + Leaflet + GPS + Parser Link Google Maps)
 */
export default function FreeMapPicker({
  value = null, // { lat, lng }
  originCoords = null, // Optional titik basecamp barber untuk perbandingan visual
  originLabel = 'Basecamp Barber',
  pinLabel = 'Lokasi Dipilih',
  onChange, // (coords, optionalAddressText) => void
  heightClass = 'h-52',
  compact = false,
  showLinkParser = true
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const originMarkerRef = useRef(null);

  const [leafletReady, setLeafletReady] = useState(false);
  const [mapLoadError, setMapLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [mapsLinkInput, setMapsLinkInput] = useState('');
  const [isParsingLink, setIsParsingLink] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const activeCoords = isValidCoords(value)
    ? value
    : (isValidCoords(originCoords) ? originCoords : DEFAULT_MAP_CENTER);

  const initialCenterRef = useRef({
    lat: activeCoords.lat,
    lng: activeCoords.lng,
    zoom: isValidCoords(value) ? 16 : 13,
    pinLabel
  });

  // Keep latest callback ref outside render so Leaflet handlers never capture stale props
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let active = true;
    ensureLeafletLoaded()
      .then(() => {
        if (active) setLeafletReady(true);
      })
      .catch(() => {
        if (active) setMapLoadError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Initialize Leaflet Map once ready
  useEffect(() => {
    if (!leafletReady || !mapContainerRef.current || mapInstanceRef.current) return;
    const L = window.L;
    if (!L) return;

    const initCfg = initialCenterRef.current;
    const map = L.map(mapContainerRef.current, {
      center: [initCfg.lat, initCfg.lng],
      zoom: initCfg.zoom,
      zoomControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19
    }).addTo(map);

    const pinIcon = L.divIcon({
      className: 'ecukur-custom-pin',
      html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#285844;border:3px solid #ffffff;transform:rotate(-45deg);box-shadow:0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div></div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 28]
    });

    const marker = L.marker([initCfg.lat, initCfg.lng], {
      draggable: true,
      icon: pinIcon
    }).addTo(map);

    marker.bindTooltip(initCfg.pinLabel, { direction: 'top', offset: [0, -24] });

    const commitPoint = async (lat, lng) => {
      const next = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      const addr = await reverseGeocodeNominatim(next.lat, next.lng);
      onChangeRef.current?.(next, addr || undefined);
    };

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      void commitPoint(pos.lat, pos.lng);
    });

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      void commitPoint(lat, lng);
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    // Fix resize rendering inside modals/tabs
    setTimeout(() => {
      try {
        map.invalidateSize();
      } catch {}
    }, 200);

    return () => {
      try {
        map.remove();
      } catch {}
      mapInstanceRef.current = null;
      markerRef.current = null;
      originMarkerRef.current = null;
    };
  }, [leafletReady]);

  const valueLat = value?.lat;
  const valueLng = value?.lng;

  // Sync marker position when value prop changes externally
  useEffect(() => {
    const map = mapInstanceRef.current;
    const marker = markerRef.current;
    const coords = { lat: valueLat, lng: valueLng };
    if (!map || !marker || !isValidCoords(coords)) return;
    marker.setLatLng([coords.lat, coords.lng]);
    map.setView([coords.lat, coords.lng], Math.max(map.getZoom(), 15), { animate: true });
  }, [valueLat, valueLng]);

  const originLat = originCoords?.lat;
  const originLng = originCoords?.lng;

  // Sync optional origin (barber basecamp) marker
  useEffect(() => {
    const map = mapInstanceRef.current;
    const L = window.L;
    if (!map || !L) return;

    if (originMarkerRef.current) {
      try {
        originMarkerRef.current.remove();
      } catch {}
      originMarkerRef.current = null;
    }

    const orig = { lat: originLat, lng: originLng };
    if (isValidCoords(orig)) {
      const originIcon = L.divIcon({
        className: 'ecukur-origin-pin',
        html: `<div style="width:22px;height:22px;border-radius:9999px;background:#171717;border:2.5px solid #fbbf24;box-shadow:0 2px 8px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fbbf24;font-size:10px;font-weight:bold;">✂</div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });
      const m = L.marker([orig.lat, orig.lng], {
        draggable: false,
        icon: originIcon
      }).addTo(map);
      m.bindTooltip(originLabel, { direction: 'top', offset: [0, -10] });
      originMarkerRef.current = m;
    }
  }, [leafletReady, originLat, originLng, originLabel]);

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusMsg('Browser Anda tidak mendukung akses GPS.');
      return;
    }
    setIsLocatingGps(true);
    setStatusMsg('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        };
        const addr = await reverseGeocodeNominatim(next.lat, next.lng);
        onChange?.(next, addr || undefined);
        setIsLocatingGps(false);
        setStatusMsg('Titik GPS berhasil diambil! Geser pin jika ingin lebih presisi.');
      },
      (err) => {
        setIsLocatingGps(false);
        setStatusMsg(
          err?.code === 1
            ? 'Izin lokasi ditolak. Aktifkan izin GPS atau klik langsung di peta.'
            : 'Gagal membaca GPS. Silakan cari alamat atau klik langsung di peta.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const handleSearchAddress = async (e) => {
    if (e) e.preventDefault();
    if (searchQuery.trim().length < 3) {
      setStatusMsg('Ketik minimal 3 huruf nama jalan/kecamatan.');
      return;
    }
    setIsSearching(true);
    setStatusMsg('');
    const results = await searchAddressNominatim(searchQuery);
    setSearchResults(results);
    setIsSearching(false);
    if (results.length === 0) {
      setStatusMsg('Alamat tidak ditemukan. Coba kata kunci kecamatan/kota atau klik langsung di peta.');
    }
  };

  const handleParseMapsLink = async () => {
    if (!mapsLinkInput.trim()) return;
    setIsParsingLink(true);
    setStatusMsg('');
    const { coords } = await resolveGoogleMapsCoords(mapsLinkInput);
    setIsParsingLink(false);
    if (coords) {
      const addr = await reverseGeocodeNominatim(coords.lat, coords.lng);
      onChange?.(coords, addr || undefined);
      setStatusMsg('Titik koordinat dari link Google Maps berhasil diterapkan!');
    } else {
      setStatusMsg('Link Google Maps belum mengandung koordinat. Coba klik "GPS Saya" atau tandai di peta.');
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Toolbar: Cari Alamat & GPS */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 flex gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleSearchAddress();
                }
              }}
              placeholder="Cari jalan / kelurahan / patokan..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
            />
          </div>
          <button
            type="button"
            onClick={handleSearchAddress}
            disabled={isSearching}
            className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-xl shrink-0 flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Cari'}
          </button>
        </div>

        <button
          type="button"
          onClick={handleUseGps}
          disabled={isLocatingGps}
          className="px-3 py-2 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-bold rounded-xl shrink-0 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-2xs"
        >
          {isLocatingGps ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Navigation className="w-3.5 h-3.5" />
          )}
          <span>{isLocatingGps ? 'Mendeteksi...' : 'Gunakan GPS Saya'}</span>
        </button>
      </div>

      {/* Search Dropdown Results */}
      {searchResults.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-xl divide-y divide-neutral-100 max-h-36 overflow-y-auto shadow-sm">
          {searchResults.map((item, idx) => (
            <button
              key={`${item.lat}-${item.lng}-${idx}`}
              type="button"
              onClick={() => {
                onChange?.({ lat: Number(item.lat.toFixed(6)), lng: Number(item.lng.toFixed(6)) }, item.label);
                setSearchResults([]);
                setStatusMsg('Titik dipilih dari hasil pencarian. Geser pin jika kurang pas.');
              }}
              className="w-full text-left px-3 py-2 text-[11px] hover:bg-[#D9E5DC]/30 text-neutral-700 flex items-start gap-2 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#285844] shrink-0 mt-0.5" />
              <span className="line-clamp-2">{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Optional: Paste Google Maps Link */}
      {showLinkParser && (
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Link2 className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={mapsLinkInput}
              onChange={(e) => setMapsLinkInput(e.target.value)}
              placeholder="Atau tempel link Shareloc Google Maps / koordinat (-6.2, 106.8)"
              className="w-full pl-8 pr-3 py-2 text-[11px] bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:border-[#285844]"
            />
          </div>
          <button
            type="button"
            onClick={handleParseMapsLink}
            disabled={isParsingLink || !mapsLinkInput.trim()}
            className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-[11px] font-bold rounded-xl shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isParsingLink ? '...' : 'Ambil Titik'}
          </button>
        </div>
      )}

      {/* Interactive Map Canvas */}
      <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-neutral-300 bg-neutral-100`}>
        {!mapLoadError ? (
          <>
            <div ref={mapContainerRef} className="w-full h-full z-0" />
            {!leafletReady && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-neutral-100 text-neutral-500 text-xs gap-1.5 z-10">
                <Loader2 className="w-5 h-5 animate-spin text-[#285844]" />
                <span>Memuat peta interaktif...</span>
              </div>
            )}
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-xs text-neutral-500 space-y-2">
            <MapPin className="w-6 h-6 text-[#285844]" />
            <p>Peta interaktif tidak dapat dimuat. Gunakan tombol <strong>GPS Saya</strong> atau tempel link Google Maps di atas.</p>
          </div>
        )}
      </div>

      {/* Footer Info: Selected Coordinates & Direct Google Maps Preview */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="text-neutral-500">
          {isValidCoords(value) ? (
            <span className="font-mono text-[#285844] font-semibold">
              📍 Pin: {Number(value.lat).toFixed(5)}, {Number(value.lng).toFixed(5)}
            </span>
          ) : (
            <span>Klik peta atau geser pin hijau untuk menandai titik lokasi persis.</span>
          )}
        </div>

        {isValidCoords(value) && (
          <a
            href={buildGoogleMapsPinUrl(value.lat, value.lng)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-bold text-[#285844] hover:underline"
          >
            <span>Cek di Google Maps</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {statusMsg && !compact && (
        <p className="text-[11px] text-[#285844] font-medium bg-[#D9E5DC]/40 px-3 py-1.5 rounded-lg">
          {statusMsg}
        </p>
      )}
    </div>
  );
}
