/**
 * E-KeCukur — Free Maps, Geocoding, Google Maps Link Parser & Distance/Ongkir Helpers
 * 100% gratis tanpa Google Cloud Billing / API Key berbayar.
 * Menggunakan OpenStreetMap Nominatim + OSRM Routing + Haversine Fallback + Google Maps Deep Links.
 */

export const DEFAULT_MAP_CENTER = { lat: -6.200000, lng: 106.816666 }; // Jakarta default

export const DEFAULT_HOME_SERVICE_CONFIG = {
  enabled: true,
  maxRadiusKm: 15,
  pricePerKm: 3000,
  freeRadiusKm: 0,
  minShippingFee: 5000
};

export const SERVICE_MODES = [
  {
    id: 'studio',
    label: 'Di Barber / Studio',
    shortLabel: 'Di Barber',
    badge: '✂️ Di Barber',
    desc: 'Pelanggan datang langsung ke lokasi barber. Tidak ada fitur pilih lokasi/ongkir.'
  },
  {
    id: 'home_service',
    label: 'Home Service (Panggilan)',
    shortLabel: 'Home Service',
    badge: '🛵 Home Service',
    desc: 'Khusus cukur panggilan ke rumah. Pelanggan wajib pin lokasi & bayar estimasi ongkir.'
  },
  {
    id: 'hybrid',
    label: 'Hybrid (Barber / Home Service)',
    shortLabel: 'Hybrid',
    badge: '🔄 Barber / Panggilan',
    desc: 'Pelanggan bebas memilih datang ke barber atau panggil ke rumah (+ ongkir).'
  }
];

export function normalizeServiceMode(mode) {
  if (mode === 'home_service' || mode === 'hybrid' || mode === 'studio') {
    return mode;
  }
  return 'studio';
}

export function isValidCoords(coords) {
  if (!coords || typeof coords !== 'object') return false;
  const lat = Number(coords.lat);
  const lng = Number(coords.lng);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Ekstrak koordinat { lat, lng } dari berbagai format link Google Maps atau teks koordinat langsung.
 */
export function parseCoordsFromGoogleMapsUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const text = decodeURIComponent(input.trim());

  // 1. Format koordinat langsung: "-6.23456, 106.81234"
  const directMatch = text.match(/^\s*(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})\s*$/);
  if (directMatch) {
    const coords = { lat: Number(directMatch[1]), lng: Number(directMatch[2]) };
    if (isValidCoords(coords)) return coords;
  }

  // 2. Format !3dLAT!4dLNG (umum di link Google Maps Place / Share)
  const dataMatch = text.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (dataMatch) {
    const coords = { lat: Number(dataMatch[1]), lng: Number(dataMatch[2]) };
    if (isValidCoords(coords)) return coords;
  }

  // 3. Format @LAT,LNG (standar URL browser Google Maps)
  const atMatch = text.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if (atMatch) {
    const coords = { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
    if (isValidCoords(coords)) return coords;
  }

  // 4. Format ?q=LAT,LNG / &query=LAT,LNG / &ll=LAT,LNG / /dir/LAT,LNG
  const paramMatch = text.match(/(?:[?&](?:q|query|ll|center|destination)=|\/dir\/|\/search\/)(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/i);
  if (paramMatch) {
    const coords = { lat: Number(paramMatch[1]), lng: Number(paramMatch[2]) };
    if (isValidCoords(coords)) return coords;
  }

  return null;
}

/**
 * Resolve URL Google Maps (termasuk shortlink maps.app.goo.gl jika server endpoint tersedia).
 */
export async function resolveGoogleMapsCoords(urlOrCoords) {
  const localParsed = parseCoordsFromGoogleMapsUrl(urlOrCoords);
  if (localParsed) return { coords: localParsed, resolvedUrl: urlOrCoords };

  const trimmed = String(urlOrCoords || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) return { coords: null, resolvedUrl: null };

  try {
    const res = await fetch('/api/maps/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: trimmed })
    });
    if (!res.ok) return { coords: null, resolvedUrl: null };
    const data = await res.json();
    if (data?.success && isValidCoords(data.coords)) {
      return { coords: data.coords, resolvedUrl: data.resolvedUrl || trimmed };
    }
  } catch {
    // Abaikan error network; fallback tetap aman
  }
  return { coords: null, resolvedUrl: null };
}

export function buildGoogleMapsPinUrl(lat, lng) {
  if (!isValidCoords({ lat, lng })) return '';
  return `https://www.google.com/maps/search/?api=1&query=${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}`;
}

export function buildGoogleMapsDirectionsUrl(origin, destination) {
  if (!isValidCoords(destination)) return '';
  const destStr = `${Number(destination.lat).toFixed(6)},${Number(destination.lng).toFixed(6)}`;
  if (isValidCoords(origin)) {
    const origStr = `${Number(origin.lat).toFixed(6)},${Number(origin.lng).toFixed(6)}`;
    return `https://www.google.com/maps/dir/?api=1&origin=${origStr}&destination=${destStr}&travelmode=two-wheeler`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${destStr}&travelmode=two-wheeler`;
}

export function buildGoogleMapsEmbedUrl(lat, lng) {
  if (!isValidCoords({ lat, lng })) return '';
  return `https://maps.google.com/maps?q=${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}&z=16&output=embed`;
}

/**
 * Hitung jarak garis lurus (Haversine) dalam km.
 */
export function haversineDistanceKm(a, b) {
  if (!isValidCoords(a) || !isValidCoords(b)) return 0;
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(b.lat) - Number(a.lat));
  const dLon = toRad(Number(b.lng) - Number(a.lng));
  const lat1 = toRad(Number(a.lat));
  const lat2 = toRad(Number(b.lat));

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

/**
 * Hitung jarak rute jalan asli menggunakan OSRM Routing API gratis,
 * dengan fallback otomatis ke estimasi Haversine x 1.25 faktor jalan raya.
 */
export async function calculateRouteDistance(origin, destination) {
  if (!isValidCoords(origin) || !isValidCoords(destination)) {
    return { distanceKm: 0, durationMinutes: 0, source: 'invalid' };
  }

  const straightKm = haversineDistanceKm(origin, destination);
  // Jika sangat dekat (< 50m), langsung 0.1 km
  if (straightKm < 0.05) {
    return { distanceKm: 0.1, durationMinutes: 1, source: 'osrm' };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const url = `https://router.project-osrm.org/route/v1/driving/${Number(origin.lng)},${Number(origin.lat)};${Number(destination.lng)},${Number(destination.lat)}?overview=false`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route && typeof route.distance === 'number') {
        const km = Math.max(0.1, Math.round((route.distance / 1000) * 10) / 10);
        const mins = Math.max(2, Math.round((route.duration || 0) / 60));
        return { distanceKm: km, durationMinutes: mins, source: 'osrm' };
      }
    }
  } catch {
    // Fallback ke estimasi Haversine
  }

  const estimatedRoadKm = Math.max(0.1, Math.round(straightKm * 1.25 * 10) / 10);
  const estimatedMins = Math.max(3, Math.round(estimatedRoadKm * 2.5));
  return { distanceKm: estimatedRoadKm, durationMinutes: estimatedMins, source: 'estimate' };
}

/**
 * Hitung biaya ongkir Home Service berdasarkan jarak (km) & konfigurasi tarif barber.
 */
export function calculateShippingFee(distanceKm, homeServiceConfig = {}) {
  const cfg = { ...DEFAULT_HOME_SERVICE_CONFIG, ...(homeServiceConfig || {}) };
  const km = Math.max(0, Number(distanceKm) || 0);
  const maxRadiusKm = Math.max(1, Number(cfg.maxRadiusKm) || 15);
  const freeRadiusKm = Math.max(0, Number(cfg.freeRadiusKm) || 0);
  const pricePerKm = Math.max(0, Number(cfg.pricePerKm) || 0);
  const minShippingFee = Math.max(0, Number(cfg.minShippingFee) || 0);

  const outOfRange = km > maxRadiusKm;
  if (km <= freeRadiusKm) {
    return {
      shippingFee: 0,
      outOfRange,
      maxRadiusKm,
      billableKm: 0,
      isFreeNearby: true
    };
  }

  const billableKm = Math.max(0, km - freeRadiusKm);
  const rawFee = billableKm * pricePerKm;
  // Bulatkan ke kelipatan Rp 500 terdekat agar nominal bersih & ramah dibayar
  let fee = Math.round(rawFee / 500) * 500;
  if (billableKm > 0 && fee < minShippingFee) {
    fee = minShippingFee;
  }

  return {
    shippingFee: fee,
    outOfRange,
    maxRadiusKm,
    billableKm: Math.round(billableKm * 10) / 10,
    isFreeNearby: false
  };
}

/**
 * Cari alamat menggunakan OpenStreetMap Nominatim gratis (fokus wilayah Indonesia).
 */
export async function searchAddressNominatim(query) {
  const q = String(query || '').trim();
  if (q.length < 3) return [];
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=id&limit=5&addressdetails=1&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept-Language': 'id' }
    });
    clearTimeout(timeoutId);
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((item) => ({
      label: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon)
    })).filter((item) => isValidCoords(item));
  } catch {
    return [];
  }
}

/**
 * Reverse geocode koordinat ke alamat teks menggunakan Nominatim.
 */
export async function reverseGeocodeNominatim(lat, lng) {
  if (!isValidCoords({ lat, lng })) return '';
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${Number(lat)}&lon=${Number(lng)}&zoom=17`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept-Language': 'id' }
    });
    clearTimeout(timeoutId);
    if (!res.ok) return '';
    const data = await res.json();
    return data?.display_name || '';
  } catch {
    return '';
  }
}
