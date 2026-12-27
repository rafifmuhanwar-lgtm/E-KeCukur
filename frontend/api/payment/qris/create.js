import { randomUUID } from 'node:crypto';
import { getSupabaseAdmin } from './supabaseAdmin.js';


const MASTER_QRIS_STATIC = '00020101021126570011ID.DANA.WWW011893600915303714994002090371499400303UMI51440014ID.CO.QRIS.WWW0215ID10266433150900303UMI5204737253033605802ID5924Bayar Via Qris, Komputer6006Bekasi61051732063042B20';
const MASTER_QRIS_SECONDARY = '00020101021126610016ID.CO.SHOPEE.WWW01189360091800245634320208245634320303UMI51440014ID.CO.QRIS.WWW0215ID10266743022640303UMI5204581753033605802ID5909KreaWords6006BEKASI61051732062070703A0163042CD3';

const MASTER_QRIS_1 = {
  slot: 'QRIS_1',
  merchantName: 'Bayar Via Qris, Komputer',
  staticQris: MASTER_QRIS_STATIC
};

const MASTER_QRIS_2 = {
  slot: 'QRIS_2',
  merchantName: 'KreaWords (KREAWORDS - SOFTWARE)',
  staticQris: MASTER_QRIS_SECONDARY
};

async function resolveActiveMasterQris(supabase) {
  let mode = 'qris1';
  try {
    const { data: cfg } = await supabase
      .from('barbers')
      .select('features')
      .eq('email', 'system@ecukur.biz.id')
      .maybeSingle();
    const rawMode = String(cfg?.features?.platformSettings?.qrisRoutingMode || 'qris1').toLowerCase();
    if (rawMode === 'qris2' || rawMode === 'mixed') {
      mode = rawMode;
    }
  } catch {}

  if (mode === 'qris2') {
    return { ...MASTER_QRIS_2, mode };
  }

  if (mode === 'mixed') {
    // Rotasi bergantian QRIS 1 <-> QRIS 2 berdasarkan transaksi QRIS terakhir (stateless-safe di Vercel)
    try {
      const { data: lastRow } = await supabase
        .from('qris_payments')
        .select('qris_image_url')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      const lastUrl = String(lastRow?.qris_image_url || '');
      const lastWasQris1 = lastUrl.includes('Bayar%20Via%20Qris') || lastUrl.includes('ID.DANA.WWW');
      if (lastWasQris1) {
        return { ...MASTER_QRIS_2, mode };
      }
      return { ...MASTER_QRIS_1, mode };
    } catch {
      return Math.random() < 0.5 ? { ...MASTER_QRIS_1, mode } : { ...MASTER_QRIS_2, mode };
    }
  }

  return { ...MASTER_QRIS_1, mode };
}

function crc16ccitt(str) {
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

function generateDynamicQris(amount, staticQris = MASTER_QRIS_STATIC) {
  let base = (staticQris || MASTER_QRIS_STATIC).trim();
  const crcIdx = base.lastIndexOf('6304');
  if (crcIdx !== -1) base = base.slice(0, crcIdx);
  base = base.replace('010211', '010212');

  const cleanAmt = Math.round(Number(amount) || 0);
  const amtStr = String(cleanAmt);
  const amtLen = amtStr.length < 10 ? '0' + amtStr.length : String(amtStr.length);
  const tag54 = '54' + amtLen + amtStr;

  const idx58 = base.indexOf('5802ID');
  if (idx58 !== -1) {
    base = base.slice(0, idx58) + tag54 + base.slice(idx58);
  } else {
    base = base + tag54;
  }

  const toSign = base + '6304';
  return toSign + crc16ccitt(toSign);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-api-key, authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  try {
    const {
      type = 'BOOKING',
      amount = 0,
      bookingId = null,
      barberId = null,
      customerName = 'Pelanggan',
      customerPhone = ''
    } = req.body || {};

    const paymentType = String(type).toUpperCase();
    const isPlanPayment = /^PLAN_(BARBER|CAPSTER)(_\d+M)?$/.test(paymentType);
    const baseAmount = Number(amount);
    if (!(['BOOKING', 'TIP'].includes(paymentType) || isPlanPayment) || !Number.isSafeInteger(baseAmount) || baseAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Tipe atau nominal pembayaran tidak valid.' });
    }

    const supabase = getSupabaseAdmin();
    let resolvedBarberId = barberId ? String(barberId) : null;
    const resolvedBookingId = bookingId ? String(bookingId) : null;
    if (paymentType === 'BOOKING') {
      if (!resolvedBookingId) {
        return res.status(400).json({ success: false, message: 'ID booking diperlukan untuk pembayaran booking.' });
      }

      const { data: booking, error: bookingError } = await supabase
        .from('bookings')
        .select('id, total_price, booking_status, payment_status')
        .eq('id', resolvedBookingId)
        .maybeSingle();
      if (bookingError) throw bookingError;
      if (!booking) return res.status(404).json({ success: false, message: 'Booking tidak ditemukan.' });
      if (Number(booking.total_price) !== baseAmount) {
        return res.status(400).json({ success: false, message: 'Nominal pembayaran tidak sesuai booking.' });
      }
      if (booking.booking_status !== 'PENDING_PAYMENT' || booking.payment_status === 'PAID') {
        return res.status(409).json({ success: false, message: 'Booking tidak menunggu pembayaran.' });
      }
    }
    if (paymentType === 'TIP' || isPlanPayment) {
      if (!resolvedBarberId) {
        return res.status(400).json({
          success: false,
          message: isPlanPayment
            ? 'ID barber diperlukan untuk pembayaran paket langganan.'
            : 'ID barber diperlukan untuk pembayaran tip.'
        });
      }

      const { data: barber, error: barberError } = await supabase
        .from('barbers')
        .select('id')
        .eq('id', resolvedBarberId)
        .maybeSingle();
      if (barberError) throw barberError;
      if (!barber) {
        return res.status(404).json({
          success: false,
          message: isPlanPayment ? 'Akun barber tidak ditemukan.' : 'Barber penerima tip tidak ditemukan.'
        });
      }
      resolvedBarberId = barber.id;
    }

    // Cegah tabrakan nominal jika ada transaksi bersamaan: cari kode unik yang belum dipakai
    const now = new Date();
    const { error: expireError } = await supabase
      .from('qris_payments')
      .update({ status: 'EXPIRED', updated_at: now.toISOString() })
      .eq('status', 'PENDING')
      .lte('expires_at', now.toISOString());
    if (expireError) throw expireError;
    const { error: missingExpiryError } = await supabase
      .from('qris_payments')
      .update({ status: 'EXPIRED', updated_at: now.toISOString() })
      .eq('status', 'PENDING')
      .is('expires_at', null);
    if (missingExpiryError) throw missingExpiryError;

    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: pendingRows, error: pendingError } = await supabase
      .from('qris_payments')
      .select('total_amount')
      .eq('status', 'PENDING')
      .gte('created_at', fifteenMinsAgo);
    if (pendingError) throw pendingError;

    // Pilih Master QRIS aktif sesuai mode dari Portal Admin (qris1 / qris2 / mixed)
    const selectedMasterQris = await resolveActiveMasterQris(supabase);

    const occupiedTotals = new Set((pendingRows || []).map((row) => Number(row.total_amount)));
    let payment = null;
    for (let attempt = 0; attempt < 899; attempt += 1) {
      const uniqueCode = 100 + Math.floor(Math.random() * 899);
      const totalAmount = baseAmount + uniqueCode;
      if (occupiedTotals.has(totalAmount)) continue;

      const referenceId = `ECK-${randomUUID().toUpperCase()}`;
      const dynamicQrisStr = generateDynamicQris(totalAmount, selectedMasterQris.staticQris);
      const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&margin=12&data=${encodeURIComponent(dynamicQrisStr)}`;
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const { error: insertError } = await supabase.from('qris_payments').insert({
        reference_id: referenceId,
        type: paymentType,
        booking_id: resolvedBookingId,
        barber_id: resolvedBarberId,
        customer_name: String(customerName || 'Pelanggan').slice(0, 120),
        customer_phone: String(customerPhone || '').slice(0, 40),
        base_amount: baseAmount,
        unique_code: uniqueCode,
        total_amount: totalAmount,
        qris_image_url: qrImageUrl,
        status: 'PENDING',
        expires_at: expiresAt
      });

      if (insertError?.code === '23505') {
        occupiedTotals.add(totalAmount);
        continue;
      }
      if (insertError) throw insertError;

      payment = {
        referenceId,
        type: paymentType,
        bookingId: resolvedBookingId,
        barberId: resolvedBarberId,
        customerName,
        customerPhone,
        baseAmount,
        uniqueCode,
        totalAmount,
        formattedTotal: `Rp ${totalAmount.toLocaleString('id-ID')}`,
        qrisSlot: selectedMasterQris.slot,
        qrisMerchantName: selectedMasterQris.merchantName,
        qrisRoutingMode: selectedMasterQris.mode,
        qrisString: dynamicQrisStr,
        qrisImageUrl: qrImageUrl,
        status: 'PENDING',
        expiresAt
      };
      break;
    }

    if (!payment) {
      return res.status(503).json({ success: false, message: 'Slot nominal QRIS sedang penuh. Coba lagi sebentar.' });
    }

    // Kirim notifikasi transaksi QRIS masuk ke Telegram Admin (await agar tidak terpotong lifecycle Vercel Serverless)
    const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const tgGroupId = (process.env.TELEGRAM_GROUP_ID || '-1004385368403').trim();
    if (tgToken && tgGroupId) {
      try {
        const nowWib = new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
        await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(4000),
          body: JSON.stringify({
            chat_id: tgGroupId,
            parse_mode: 'HTML',
            text:
              `🧾 <b>[TAGIHAN QRIS DIBUAT]</b>\n` +
              `━━━━━━━━━━━━━━━━━━━\n` +
              `• <b>Tipe:</b> ${paymentType}\n` +
              `• <b>Pelanggan:</b> ${String(customerName || 'Pelanggan').replace(/[<>&]/g, '')}\n` +
              `• <b>Total Tagihan:</b> <b>Rp ${Number(payment.totalAmount || 0).toLocaleString('id-ID')}</b>\n` +
              `• <b>Ref QRIS:</b> <code>${payment.referenceId}</code>\n` +
              `• <b>QRIS Tujuan:</b> ${payment.qrisSlot === 'QRIS_2' ? 'QRIS 2' : 'QRIS 1'} — ${payment.qrisMerchantName}\n` +
              `• <b>Mode Routing:</b> ${payment.qrisRoutingMode}\n` +
              `• <b>Waktu:</b> ${nowWib} WIB\n` +
              `━━━━━━━━━━━━━━━━━━━\n` +
              `<i>Menunggu pembayaran pelanggan (berlaku 15 menit).</i>`
          })
        });
      } catch (tgErr) {
        console.warn('Telegram alert failed on QRIS create:', tgErr?.message);
      }
    }

    return res.status(200).json({ success: true, payment });
  } catch (err) {
    console.error('QRIS payment creation failed:', err);
    const statusCode = err.code === 'SUPABASE_SERVER_CONFIG' ? 503 : 500;
    return res.status(statusCode).json({ success: false, message: 'Tagihan QRIS gagal dibuat.' });
  }
}

