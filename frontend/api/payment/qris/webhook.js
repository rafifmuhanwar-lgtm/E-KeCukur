import { timingSafeEqual } from 'node:crypto';
import { getSupabaseAdmin } from './supabaseAdmin.js';

const CONFIGURED_SECRET = (process.env.QRIS_WEBHOOK_SECRET || '').trim();
const EXPECTED_SECRET = CONFIGURED_SECRET;

function isValidWebhookSecret(providedSecret, expectedSecret) {
  if (typeof providedSecret !== 'string' || providedSecret.length === 0) {
    return false;
  }
  if (!expectedSecret || typeof expectedSecret !== 'string') {
    return false;
  }

  const provided = Buffer.from(providedSecret, 'utf8');
  const expected = Buffer.from(expectedSecret, 'utf8');
  if (provided.length === expected.length && timingSafeEqual(provided, expected)) {
    return true;
  }
  return false;
}

function parseNotificationAmount(input) {
  if (typeof input === 'number') return Math.round(input);
  if (!input || typeof input !== 'string') return 0;

  const cleaned = input.replace(/\s+/g, ' ');

  // 1. Format dengan Rp atau IDR (e.g. Rp 50.123, Rp50.123,00, IDR 50.123)
  let match = cleaned.match(/(?:rp\.?|idr)\s*([0-9.,]+)/i);
  if (match) {
    let numStr = match[1].trim();
    if (/[.,]\d{2}$/.test(numStr)) numStr = numStr.slice(0, -3);
    const val = parseInt(numStr.replace(/\D/g, ''), 10);
    if (!isNaN(val) && val > 0) return val;
  }

  // 2. Format ribuan bertitik/koma (e.g. 50.123 atau 50,123)
  match = cleaned.match(/\b([0-9]{1,3}(?:[.,][0-9]{3})+)(?:[.,]\d{2})?\b/);
  if (match) {
    const val = parseInt(match[1].replace(/\D/g, ''), 10);
    if (!isNaN(val) && val > 0) return val;
  }

  // 3. Digit murni 4-9 digit (e.g. 50123)
  match = cleaned.match(/\b([0-9]{4,9})\b/);
  if (match) {
    const val = parseInt(match[1], 10);
    if (!isNaN(val) && val > 0) return val;
  }

  return 0;
}

async function sendTelegramPaymentNotification(payment, targetAmount) {
  try {
    const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const groupId = (process.env.TELEGRAM_GROUP_ID || '-1004385368403').trim();
    if (!token || !groupId) return;

    const isTip = payment?.type === 'TIP' || payment?.coffeeLabel;
    const typeLabel = isTip ? '☕ TIP KOPI CAPSTER' : '💈 BOOKING CUKUR';
    const customer = payment?.customer_name || payment?.customerName || 'Pelanggan E-CUKUR';
    const amountVal = targetAmount || payment?.total_amount || payment?.total_price || 0;
    const formattedAmount = Number(amountVal).toLocaleString('id-ID');
    const ref = payment?.reference_id || payment?.id || 'ECK-' + Date.now().toString().slice(-6);
    const service = payment?.service_name || payment?.serviceName || '';
    const barber = payment?.barber_name || payment?.barberName || '';
    const nowStr = new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });

    let text = 
      `💸 <b>[PEMBAYARAN QRIS DITERIMA]</b>\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `🏷️ <b>Tipe:</b> ${typeLabel}\n` +
      `👤 <b>Pelanggan:</b> ${customer}\n`;

    if (barber) {
      text += `💈 <b>Barber:</b> ${barber}\n`;
    }
    if (service) {
      text += `✂️ <b>Layanan:</b> ${service}\n`;
    }

    text += 
      `💰 <b>Total Lunas:</b> Rp ${formattedAmount}\n` +
      `🔖 <b>Ref:</b> <code>${ref}</code>\n` +
      `🕒 <b>Waktu:</b> ${nowStr} WIB\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `✅ Status: <b>LUNAS OTOMATIS</b>\n` +
      `<i>Jadwal & mutasi telah diperbarui ke sistem.</i>`;

    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: groupId,
        text,
        parse_mode: 'HTML'
      })
    });
  } catch (err) {
    console.warn('[Telegram Alert Failed]:', err.message);
  }
}

export default async function handler(req, res) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, x-api-key, authorization'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'active',
      message: 'E-CUKUR QRIS Webhook Listener is live on Vercel',
      requiredHeader: 'x-api-key',
      method: 'POST'
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = { text: body };
      }
    }

    const payload = body || {};

    const authorization = req.headers.authorization;
    const bearerSecret = typeof authorization === 'string'
      ? authorization.match(/^Bearer\s+(.+)$/i)?.[1]
      : undefined;

    // Keamanan: Hanya izinkan autentikasi webhook melalui HTTP Header (X-API-KEY / Bearer / X-Webhook-Secret)
    // Jangan izinkan secret melalui query string atau payload body karena rentan terekspos log/browser history
    const providedSecret = (
      req.headers['x-api-key'] ||
      req.headers['x-webhook-secret'] ||
      bearerSecret ||
      ''
    ).trim();

    if (!EXPECTED_SECRET) {
      return res.status(503).json({ success: false, message: 'Webhook secret belum dikonfigurasi di server' });
    }

    if (!providedSecret || !isValidWebhookSecret(providedSecret, EXPECTED_SECRET)) {
      return res.status(401).json({ success: false, message: 'Unauthorized: Secret key header tidak valid atau tidak disertakan' });
    }

    // Tangani Test Connection / Ping dari aplikasi seperti Payhook
    if (payload.test || payload.ping || payload.action === 'test' || payload.event === 'ping' || payload.type === 'test') {
      return res.status(200).json({
        success: true,
        message: 'Koneksi Payhook berhasil terhubung ke server E-CUKUR!',
        service: 'E-CUKUR QRIS Webhook'
      });
    }

    let targetAmount = 0;

    const rawAmt = payload.amount ?? payload.nominal ?? payload.total ?? payload.value ?? payload.data?.amount ?? payload.data?.nominal ?? payload.data?.transaction?.amount;
    if (rawAmt !== undefined && rawAmt !== null) {
      targetAmount = parseNotificationAmount(rawAmt);
    }

    // Gabungkan seluruh kemungkinan field teks notifikasi dari Payhook / Android listener
    if (!targetAmount) {
      const combinedText = [
        payload.title,
        payload.text,
        payload.content,
        payload.subtext,
        payload.big_text,
        payload.notification,
        payload.message,
        payload.body,
        payload.raw_text,
        payload.description,
        payload.desc,
        payload.keterangan,
        payload.sender,
        typeof payload.data === 'string' ? payload.data : ''
      ].filter(Boolean).join(' ');

      targetAmount = parseNotificationAmount(combinedText);
    }

    console.log('[Vercel QRIS Webhook] Parsed Amount:', targetAmount);

    if (!targetAmount || targetAmount <= 0) {
      return res.status(400).json({
        success: false,
        matched: false,
        message: 'Tidak ada nominal pembayaran yang valid pada notifikasi.'
      });
    }

    let supabase;
    try {
      supabase = getSupabaseAdmin();
    } catch (error) {
      if (error.code === 'SUPABASE_SERVER_CONFIG') {
        return res.status(503).json({ success: false, message: 'Webhook database belum dikonfigurasi di server.' });
      }
      throw error;
    }

    let matched = false;
    let matchDetails = null;

    // 1. Coba proses via Database RPC function (jika sudah di-deploy di Supabase)
    try {
      const { data: result, error: processingError } = await supabase.rpc(
        'process_qris_payment_webhook',
        {
          p_total_amount: targetAmount,
          p_raw_notification: JSON.stringify(payload)
        }
      );

      if (!processingError && result) {
        matchDetails = result?.payment || result?.booking || null;
        matched = Boolean(matchDetails);
      } else if (processingError) {
        console.warn('RPC process_qris_payment_webhook warning (beralih ke query langsung):', processingError.message || processingError);
      }
    } catch (rpcErr) {
      console.warn('RPC call exception (beralih ke query langsung):', rpcErr.message);
    }

    // 2. Fallback query langsung ke tabel qris_payments
    if (!matched) {
      try {
        const { data: qrisRow } = await supabase
          .from('qris_payments')
          .select('*')
          .eq('status', 'PENDING')
          .eq('total_amount', targetAmount)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (qrisRow) {
          matched = true;
          matchDetails = qrisRow;
          const nowStr = new Date().toISOString();

          await supabase
            .from('qris_payments')
            .update({
              status: 'PAID',
              paid_at: nowStr,
              raw_notification: JSON.stringify(payload)
            })
            .eq('id', qrisRow.id);

          if (qrisRow.booking_id) {
            await supabase
              .from('bookings')
              .update({
                booking_status: 'CONFIRMED',
                payment_status: 'PAID',
                payment_method: 'QRIS'
              })
              .eq('id', qrisRow.booking_id);
          }

          if (qrisRow.type === 'TIP' && qrisRow.barber_id) {
            try {
              const { data: bData } = await supabase
                .from('barbers')
                .select('id, tip_balance, tips_history')
                .eq('id', qrisRow.barber_id)
                .maybeSingle();

              if (bData) {
                const currentBal = Number(bData.tip_balance) || 0;
                const history = Array.isArray(bData.tips_history) ? bData.tips_history : [];
                // Bersihkan kode unik: gunakan base_amount agar nominal tip pas sesuai pilihan (misal 10.000)
                const cleanAmount = Number(qrisRow.base_amount) || (Number(qrisRow.total_amount) - (Number(qrisRow.unique_code) || 0)) || Number(qrisRow.total_amount);
                const newTipItem = {
                  id: `tip-${Date.now()}`,
                  date: nowStr,
                  customerName: qrisRow.customer_name || 'Pelanggan Setia',
                  amount: cleanAmount,
                  coffeeLabel: 'Kopi',
                  message: 'Tip masuk via QRIS Webhook',
                  method: 'Payment Gateway QRIS'
                };
                await supabase.from('barbers').update({
                  tip_balance: currentBal + cleanAmount,
                  tips_history: [newTipItem, ...history]
                }).eq('id', bData.id);
              }
            } catch (tipErr) {
              console.warn('Tip balance update notice:', tipErr.message);
            }
          }

          if (qrisRow.type?.startsWith('PLAN_') && qrisRow.barber_id) {
            try {
              const targetPlan = qrisRow.type.replace('PLAN_', '').toLowerCase();
              await supabase.from('barbers').update({
                plan: targetPlan
              }).eq('id', qrisRow.barber_id);
            } catch (planErr) {
              console.warn('Plan upgrade update notice:', planErr.message);
            }
          }
        }
      } catch (tableErr) {
        console.warn('Tabel qris_payments fallback notice:', tableErr.message);
      }
    }

    // 3. Fallback jika record belum ada di qris_payments: cari langsung ke tabel bookings
    if (!matched) {
      try {
        const { data: bookingsList } = await supabase
          .from('bookings')
          .select('*')
          .eq('booking_status', 'PENDING_PAYMENT')
          .order('created_at', { ascending: false })
          .limit(20);

        if (bookingsList && bookingsList.length > 0) {
          let matchingBooking = bookingsList.find(b => Number(b.total_price) === targetAmount);

          if (!matchingBooking) {
            matchingBooking = bookingsList.find(b => {
              const price = Number(b.total_price);
              return targetAmount >= price + 100 && targetAmount <= price + 899;
            });
          }

          if (matchingBooking) {
            matched = true;
            matchDetails = matchingBooking;
            await supabase.from('bookings').update({
              booking_status: 'CONFIRMED',
              payment_status: 'PAID',
              payment_method: 'QRIS'
            }).eq('id', matchingBooking.id);
          }
        }
      } catch (bErr) {
        console.warn('Bookings direct fallback notice:', bErr.message);
      }
    }

    if (matched && matchDetails) {
      // Trigger notifikasi instan ke Grup Telegram
      sendTelegramPaymentNotification(matchDetails, targetAmount).catch(() => {});
    } else if (!matched) {
      // Alert mutasi QRIS masuk yang tidak cocok dengan tagihan PENDING mana pun
      const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
      const tgGroupId = (process.env.TELEGRAM_GROUP_ID || '-1004385368403').trim();
      if (tgToken && tgGroupId) {
        const rawPreview = String(rawText || JSON.stringify(payload || {})).slice(0, 220).replace(/[<>&]/g, '');
        fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: tgGroupId,
            parse_mode: 'HTML',
            text:
              `⚠️ <b>[MUTASI QRIS TIDAK COCOK]</b>\n` +
              `━━━━━━━━━━━━━━━━━━━\n` +
              `• <b>Nominal Masuk:</b> <b>Rp ${(Number(targetAmount) || 0).toLocaleString('id-ID')}</b>\n` +
              `• <b>Info Mutasi:</b> <code>${rawPreview}</code>\n` +
              `━━━━━━━━━━━━━━━━━━━\n` +
              `<i>Tidak ada tagihan PENDING yang cocok dengan nominal ini. Cek manual jika perlu.</i>`
          })
        }).catch(() => {});
      }
    }

    return res.status(200).json({
      success: true,
      matched,
      amount: targetAmount,
      details: matchDetails ? {
        id: matchDetails.id || matchDetails.reference_id,
        customerName: matchDetails.customer_name || matchDetails.customerName
      } : null,
      message: matched 
        ? `Pembayaran Rp ${targetAmount.toLocaleString('id-ID')} berhasil diverifikasi!`
        : `Dana masuk Rp ${targetAmount.toLocaleString('id-ID')} dicatat, siap dicocokkan!`
    });
  } catch (err) {
    console.error('Webhook error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}
