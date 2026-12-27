import jsQR from 'jsqr';

/**
 * QRIS Payment Gateway Client Helper & Dynamic QRIS Generator
 * Hardened for SEC-001: No local fake payment generation, strictly server-driven.
 */

export const MASTER_QRIS_STATIC = '00020101021126570011ID.DANA.WWW011893600915303714994002090371499400303UMI51440014ID.CO.QRIS.WWW0215ID10266433150900303UMI5204737253033605802ID5924Bayar Via Qris, Komputer6006Bekasi61051732063042B20';

export const MASTER_QRIS_SECONDARY = '00020101021126610016ID.CO.SHOPEE.WWW01189360091800245634320208245634320303UMI51440014ID.CO.QRIS.WWW0215ID10266743022640303UMI5204581753033605802ID5909KreaWords6006BEKASI61051732062070703A0163042CD3';

export const MASTER_QRIS_LIST = [
  {
    slot: 'QRIS_1',
    modeValue: 'qris1',
    label: 'Master QRIS 1',
    merchantName: 'Bayar Via Qris, Komputer',
    city: 'Bekasi, Jawa Barat',
    nmid: 'ID1026643315090',
    provider: 'DANA / ASPI Merchant',
    mcc: '7372',
    staticQris: MASTER_QRIS_STATIC
  },
  {
    slot: 'QRIS_2',
    modeValue: 'qris2',
    label: 'Master QRIS 2',
    merchantName: 'KreaWords (KREAWORDS - SOFTWARE)',
    city: 'Bekasi, Jawa Barat',
    nmid: 'ID1026674302264',
    provider: 'ShopeePay / ASPI Merchant',
    mcc: '5817',
    staticQris: MASTER_QRIS_SECONDARY
  }
];

const API_BASE = '/api/payment/qris';

/**
 * Standard CRC16-CCITT calculation for EMVCo / ASPI QRIS
 */
export function crc16ccitt(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    crc ^= (c << 8);
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  let hex = crc.toString(16).toUpperCase();
  while (hex.length < 4) hex = '0' + hex;
  return hex;
}

/**
 * Validate whether a string is a valid EMVCo / ASPI QRIS payload
 */
export function isValidQrisString(str) {
  if (typeof str !== 'string') return false;
  const trimmed = str.trim();
  return trimmed.startsWith('000201') && trimmed.includes('5802ID') && trimmed.length >= 40;
}

/**
 * Extract Merchant Name (Tag 59) from a QRIS payload if present
 */
export function parseQrisMerchantName(qrisStr) {
  if (typeof qrisStr !== 'string') return '';
  let idx = 0;
  while (idx + 4 <= qrisStr.length) {
    const tag = qrisStr.slice(idx, idx + 2);
    const len = parseInt(qrisStr.slice(idx + 2, idx + 4), 10);
    if (Number.isNaN(len) || len < 0 || idx + 4 + len > qrisStr.length) break;
    const val = qrisStr.slice(idx + 4, idx + 4 + len);
    if (tag === '59') return val;
    if (tag === '63') break;
    idx += 4 + len;
  }
  return '';
}

/**
 * Remove existing Tag 54 (amount) from EMVCo QRIS root tags before re-inserting
 */
function stripExistingTag54(qrisWithoutCrc) {
  let out = '';
  let idx = 0;
  while (idx + 4 <= qrisWithoutCrc.length) {
    const tag = qrisWithoutCrc.slice(idx, idx + 2);
    const len = parseInt(qrisWithoutCrc.slice(idx + 2, idx + 4), 10);
    if (Number.isNaN(len) || len < 0 || idx + 4 + len > qrisWithoutCrc.length) {
      out += qrisWithoutCrc.slice(idx);
      break;
    }
    const chunk = qrisWithoutCrc.slice(idx, idx + 4 + len);
    if (tag !== '54') {
      out += chunk;
    }
    idx += 4 + len;
  }
  return out;
}

/**
 * Decode static QRIS string from an uploaded QRIS image File in the browser
 */
export async function decodeQrisFromImageFile(file) {
  if (!file) return { success: false, error: 'File tidak ditemukan.' };

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const tryDecode = (targetW, targetH) => {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return null;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const imageData = ctx.getImageData(0, 0, targetW, targetH);
          return jsQR(imageData.data, targetW, targetH, { inversionAttempts: 'attemptBoth' });
        };

        const natW = img.naturalWidth || img.width || 600;
        const natH = img.naturalHeight || img.height || 600;
        let decoded = tryDecode(natW, natH);

        if (!decoded && (natW > 1000 || natH > 1000)) {
          const scale = 900 / Math.max(natW, natH);
          decoded = tryDecode(Math.round(natW * scale), Math.round(natH * scale));
        }

        URL.revokeObjectURL(objectUrl);

        if (!decoded?.data) {
          resolve({
            success: false,
            error: 'Kode QR tidak terbaca dari gambar. Pastikan foto QRIS jelas & tidak terpotong.'
          });
          return;
        }

        const qrisString = decoded.data.trim();
        if (!isValidQrisString(qrisString)) {
          resolve({
            success: false,
            error: 'QR terbaca, tetapi bukan format QRIS Indonesia yang valid.'
          });
          return;
        }

        resolve({
          success: true,
          qrisString,
          merchantName: parseQrisMerchantName(qrisString)
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        resolve({ success: false, error: err?.message || 'Gagal membaca gambar QRIS.' });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ success: false, error: 'Gambar tidak valid atau rusak.' });
    };
    img.src = objectUrl;
  });
}

/**
 * Convert Static QRIS String to Dynamic QRIS with exact amount (Tag 54)
 */
export function generateDynamicQris(amount, staticQris = MASTER_QRIS_STATIC) {
  if (!staticQris || typeof staticQris !== 'string') {
    staticQris = MASTER_QRIS_STATIC;
  }

  // Potong tag CRC 63 lama (8 karakter terakhir: 6304XXXX)
  let base = staticQris.trim();
  const crcIdx = base.lastIndexOf('6304');
  if (crcIdx !== -1) {
    base = base.slice(0, crcIdx);
  }

  // Hapus Tag 54 lama jika ada, dan ubah tipe 010211 (Statis) menjadi 010212 (Dinamis)
  base = stripExistingTag54(base).replace('010211', '010212');

  // Format Tag 54 (Nominal Transaksi)
  const cleanAmt = Math.round(Number(amount) || 0);
  const amtStr = String(cleanAmt);
  const amtLen = amtStr.length < 10 ? '0' + amtStr.length : String(amtStr.length);
  const tag54 = '54' + amtLen + amtStr;

  // Sisipkan Tag 54 sebelum Tag 58 (5802ID)
  const idx58 = base.indexOf('5802ID');
  if (idx58 !== -1) {
    base = base.slice(0, idx58) + tag54 + base.slice(idx58);
  } else {
    base = base + tag54;
  }

  // Hitung ulang checksum CRC16-CCITT resmi
  const toSign = base + '6304';
  const newCrc = crc16ccitt(toSign);
  return toSign + newCrc;
}

/**
 * Dapatkan URL gambar QR code dinamis siap render di tag <img>
 */
export function getDynamicQrisImageUrl(amount, staticQris = MASTER_QRIS_STATIC) {
  const dynamicPayload = generateDynamicQris(amount, staticQris);
  return `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=12&data=${encodeURIComponent(dynamicPayload)}`;
}

/**
 * Buat tagihan QRIS baru resmi melalui Backend Serverless / Express
 * SEC-001: Seluruh transaksi WAJIB dicatat oleh backend. Tidak ada fallback lokal.
 */
export async function createQrisPayment({
  type = 'BOOKING',
  amount,
  bookingId = null,
  barberId = null,
  customerName = 'Pelanggan',
  customerPhone = '',
  qrisImageUrl = null
}) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(`${API_BASE}/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        amount: Number(amount) || 0,
        bookingId,
        barberId,
        customerName,
        customerPhone,
        qrisImageUrl
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data?.success && data?.payment) {
        return data;
      }
      return {
        success: false,
        error: 'Respons server tidak mengembalikan instruksi pembayaran yang valid.'
      };
    }

    const errData = await res.json().catch(() => ({}));
    return {
      success: false,
      error: errData?.message || errData?.error || `Gagal membuat tagihan QRIS (HTTP ${res.status}).`
    };
  } catch (err) {
    const isTimeout = err.name === 'AbortError';
    console.error('[QRIS Gateway Client Error]:', err.message);
    return {
      success: false,
      error: isTimeout
        ? 'Permintaan pembuatan tagihan QRIS melebihi batas waktu (timeout). Silakan periksa koneksi Anda dan coba lagi.'
        : 'Tidak dapat terhubung ke server pembayaran. Silakan periksa koneksi internet Anda dan coba lagi.'
    };
  }
}

/**
 * Cek status tagihan QRIS (Polling terpusat ke backend)
 */
export async function checkQrisPaymentStatus(referenceId) {
  if (!referenceId) {
    return { success: false, error: 'Reference ID diperlukan', status: 'PENDING' };
  }

  try {
    const res = await fetch(`${API_BASE}/status/${encodeURIComponent(referenceId)}`);
    if (res.ok) {
      return await res.json();
    }
    const errData = await res.json().catch(() => ({}));
    return {
      success: false,
      error: errData?.message || 'Gagal memeriksa status pembayaran',
      status: 'PENDING'
    };
  } catch (err) {
    console.error('[QRIS Polling Error]:', err.message);
    return { success: false, error: err.message, status: 'PENDING' };
  }
}

// Endpoint simulasi dinonaktifkan untuk mode produksi
export async function simulateQrisPayment() {
  return {
    success: false,
    status: 'FORBIDDEN',
    message: 'Fitur simulasi pembayaran telah dinonaktifkan di lingkungan produksi.'
  };
}
