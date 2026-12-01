/**
 * Vercel Serverless Function: Resolve Google Maps Share URLs (maps.app.goo.gl / goo.gl/maps)
 * Ekstrak koordinat { lat, lng } secara aman dengan validasi allowlist domain resmi Google Maps di setiap redirect hop.
 */

const ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'maps.google.com',
  'www.google.com',
  'google.com',
  'maps.google.co.id',
  'www.google.co.id'
]);

function isAllowedGoogleMapsUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    if (!['https:', 'http:'].includes(parsed.protocol)) return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && !['80', '443'].includes(parsed.port)) return null;
    if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractCoordsFromText(text) {
  if (!text) return null;
  const decoded = decodeURIComponent(String(text));

  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /(?:[?&](?:q|query|ll|center|destination)=|\/dir\/|\/search\/)(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/i
  ];

  for (const re of patterns) {
    const match = decoded.match(re);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180 &&
        !(lat === 0 && lng === 0)
      ) {
        return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  try {
    const rawUrl = String(req.body?.url || '').trim();
    if (!rawUrl || rawUrl.length > 2048) {
      return res.status(400).json({ success: false, message: 'URL wajib diisi dan valid' });
    }

    // Cek apakah sudah mengandung koordinat langsung
    const direct = extractCoordsFromText(rawUrl);
    if (direct) {
      return res.status(200).json({ success: true, coords: direct, resolvedUrl: rawUrl });
    }

    let currentUrl = isAllowedGoogleMapsUrl(rawUrl);
    if (!currentUrl) {
      return res.status(400).json({ success: false, message: 'Hanya mendukung tautan resmi Google Maps' });
    }

    // Ikuti redirect secara manual (maks 4 hop) agar setiap hop tervalidasi allowlist Google Maps
    let finalResponse = null;
    for (let hop = 0; hop < 4; hop++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; E-Cukur-MapsResolver/1.0)'
        }
      });
      clearTimeout(timeoutId);

      const locationHeader = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && locationHeader) {
        const nextUrlRaw = new URL(locationHeader, currentUrl).toString();
        const coordsFromLocation = extractCoordsFromText(nextUrlRaw);
        if (coordsFromLocation) {
          return res.status(200).json({
            success: true,
            coords: coordsFromLocation,
            resolvedUrl: nextUrlRaw
          });
        }
        const validatedNext = isAllowedGoogleMapsUrl(nextUrlRaw);
        if (!validatedNext) {
          return res.status(400).json({ success: false, message: 'Redirect tautan keluar dari domain resmi Google Maps' });
        }
        currentUrl = validatedNext;
        continue;
      }

      finalResponse = response;
      break;
    }

    const finalUrl = finalResponse?.url || currentUrl.toString();
    let coords = extractCoordsFromText(finalUrl);

    if (!coords && finalResponse) {
      const htmlSnippet = (await finalResponse.text()).slice(0, 30000);
      coords = extractCoordsFromText(htmlSnippet);
    }

    if (!coords) {
      return res.status(200).json({ success: false, message: 'Koordinat tidak ditemukan pada tautan tersebut', resolvedUrl: finalUrl });
    }

    return res.status(200).json({
      success: true,
      coords,
      resolvedUrl: finalUrl
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err?.message || 'Gagal memproses tautan Google Maps' });
  }
}
