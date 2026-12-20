import { createClient } from '@supabase/supabase-js';

const DEFAULT_ADMIN_IDS = ['8633836292', '7937839852'];
const DEFAULT_GROUP_ID = '-1004385368403';

function getBotToken() {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function getAdminIds() {
  const envAdmins = process.env.TELEGRAM_ADMIN_IDS;
  if (!envAdmins) return DEFAULT_ADMIN_IDS;
  return envAdmins.split(',').map((id) => id.trim()).filter(Boolean);
}

function getGroupId() {
  return (process.env.TELEGRAM_GROUP_ID || DEFAULT_GROUP_ID).trim();
}

function makeSupabaseClient() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://natgqaksuousldfxydnr.supabase.co';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatRupiah(amount) {
  return `Rp ${(Number(amount) || 0).toLocaleString('id-ID')}`;
}

const inlineKeyboardMain = {
  inline_keyboard: [
    [
      { text: '📊 Ringkasan', callback_data: 'cb_ringkasan' },
      { text: '💰 Omset', callback_data: 'cb_omset' }
    ],
    [
      { text: '💈 Barber', callback_data: 'cb_barber' },
      { text: '⏳ Pending', callback_data: 'cb_pending' }
    ],
    [
      { text: '💸 Withdraw', callback_data: 'cb_withdrawals' },
      { text: '🏓 Ping Server', callback_data: 'cb_status' }
    ],
    [
      { text: '🌐 Dashboard Admin', url: 'https://ecukur.biz.id/admin/dashboard' }
    ]
  ]
};

async function sendTelegramMessage(chatId, text, parseMode = 'HTML', replyMarkup = null) {
  const token = getBotToken();
  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  const body = {
    chat_id: chatId,
    text: text
  };
  if (parseMode) body.parse_mode = parseMode;
  if (replyMarkup) body.reply_markup = replyMarkup;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return await res.json();
  } catch (err) {
    console.error('[Telegram Webhook] Failed to send message:', err);
    return null;
  }
}

async function answerCallbackQuery(callbackQueryId, text = '') {
  const token = getBotToken();
  const url = `https://api.telegram.org/bot${token}/answerCallbackQuery`;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text: text
      })
    });
  } catch {}
}

function jakartaDateRange() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const date = `${values.year}-${values.month}-${values.day}`;
  const [year, month, day] = date.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, day) - 7 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { date, start: start.toISOString(), end: end.toISOString() };
}

// ─── QUERY HELPERS ───

async function getTodaySummaryText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  const range = jakartaDateRange();
  const statuses = ['PENDING', 'PAID', 'EXPIRED', 'FAILED', 'CANCELLED'];

  try {
    const counts = await Promise.all(
      statuses.map(async (st) => {
        const { count } = await supabase
          .from('qris_payments')
          .select('reference_id', { count: 'exact', head: true })
          .eq('status', st)
          .gte('created_at', range.start)
          .lt('created_at', range.end);
        return [st, count || 0];
      })
    );
    const countMap = Object.fromEntries(counts);

    return (
      `📅 <b>Ringkasan Transaksi Hari Ini (${range.date})</b>\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `✅ <b>LUNAS (PAID):</b> ${countMap.PAID || 0}\n` +
      `⏳ <b>PENDING:</b> ${countMap.PENDING || 0}\n` +
      `❌ <b>EXPIRED / GAGAL:</b> ${(countMap.EXPIRED || 0) + (countMap.FAILED || 0) + (countMap.CANCELLED || 0)}\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `Ketik <code>/pending</code> atau tap tombol untuk rincian.`
    );
  } catch (e) {
    return `❌ Gagal memuat data hari ini: ${e.message}`;
  }
}

async function getPendingPaymentsText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  try {
    const { data, error } = await supabase
      .from('qris_payments')
      .select('reference_id,total_amount,created_at,type')
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) throw error;
    if (!data || data.length === 0) {
      return '✓ Tidak ada tagihan QRIS yang berstatus PENDING saat ini.';
    }

    let msg = `⏳ <b>DAFTAR PEMBAYARAN PENDING (${data.length}):</b>\n━━━━━━━━━━━━━━━━━━━\n`;
    data.forEach((item, idx) => {
      const timeStr = new Date(item.created_at).toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit'
      });
      msg += `${idx + 1}. <code>${item.reference_id}</code>\n   💰 Rp ${(item.total_amount || 0).toLocaleString('id-ID')} | 🕒 ${timeStr} WIB\n`;
    });
    msg += `\nKetik <code>/details &lt;REF&gt;</code> untuk rincian lengkap.`;
    return msg;
  } catch (e) {
    return `❌ Gagal memuat daftar pending: ${e.message}`;
  }
}

async function getFailedPaymentsText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  try {
    const { data, error } = await supabase
      .from('qris_payments')
      .select('reference_id,total_amount,status,created_at,type')
      .in('status', ['FAILED', 'EXPIRED', 'CANCELLED'])
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) throw error;
    if (!data || data.length === 0) {
      return '✓ Tidak ada transaksi gagal, kedaluwarsa, atau dibatalkan.';
    }

    let msg = `❌ <b>10 TRANSAKSI GAGAL / KEDALUWARSA / DIBATALKAN:</b>\n━━━━━━━━━━━━━━━━━━━\n`;
    data.forEach((item, idx) => {
      const time = item.created_at
        ? new Date(item.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
        : '-';
      msg += `${idx + 1}. <code>${item.reference_id}</code>\n`;
      msg += `   Rp ${(Number(item.total_amount) || 0).toLocaleString('id-ID')} [${item.status}] • ${time} WIB\n`;
    });
    return msg;
  } catch {
    console.error('[Telegram Webhook] Failed payment query failed.');
    return '❌ Gagal memuat transaksi gagal/kedaluwarsa. Coba lagi nanti.';
  }
}

async function getRecentTransactionsText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  try {
    const { data, error } = await supabase
      .from('qris_payments')
      .select('reference_id,total_amount,status,created_at,type')
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) throw error;
    if (!data || data.length === 0) {
      return 'Belum ada riwayat transaksi QRIS.';
    }

    let msg = `📜 <b>10 TRANSAKSI TERBARU:</b>\n━━━━━━━━━━━━━━━━━━━\n`;
    data.forEach((item, idx) => {
      const badge = item.status === 'PAID' ? '✅' : item.status === 'PENDING' ? '⏳' : '❌';
      msg += `${idx + 1}. ${badge} <code>${item.reference_id}</code>\n   Rp ${(item.total_amount || 0).toLocaleString('id-ID')} [${item.status}]\n`;
    });
    return msg;
  } catch (e) {
    return `❌ Gagal memuat riwayat transaksi: ${e.message}`;
  }
}

async function getWithdrawalsText(supabase) {
  if (!supabase) return '❌ Database belum terhubung.';
  try {
    const { data: barbers, error } = await supabase
      .from('barbers')
      .select('id, name, withdrawals_history, payout_account')
      .limit(50);

    if (error) throw error;

    let allWithdrawals = [];
    (barbers || []).forEach((b) => {
      const list = Array.isArray(b.withdrawals_history) ? b.withdrawals_history : [];
      list.forEach((w) => {
        allWithdrawals.push({
          ...w,
          barberName: b.name
        });
      });
    });

    allWithdrawals.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    if (allWithdrawals.length === 0) {
      return '✓ Belum ada riwayat penarikan saldo dari capster.';
    }

    let msg = `💸 <b>RIWAYAT PENARIKAN SALDO CAPSTER:</b>\n━━━━━━━━━━━━━━━━━━━\n`;
    allWithdrawals.slice(0, 10).forEach((w, idx) => {
      const dateStr = w.date
        ? new Date(w.date).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' })
        : '-';
      const statusIcon = (w.status || '').toLowerCase().includes('berhasil') ? '✅' : '⏳';
      msg += `${idx + 1}. ${statusIcon} <b>${w.barberName}</b>\n`;
      msg += `   💰 Rp ${(Number(w.amount) || 0).toLocaleString('id-ID')} | 🏦 ${w.bankName || 'BCA'} ${w.accountNumber || ''} (a.n ${w.accountHolder || '-'})\n`;
      msg += `   📅 ${dateStr} • Status: <i>${w.status || 'Diproses'}</i>\n`;
    });
    return msg;
  } catch (e) {
    return `❌ Gagal memuat data penarikan: ${e.message}`;
  }
}

async function searchCustomerText(supabase, keyword) {
  if (!supabase) return '❌ Database belum terhubung.';
  if (!keyword || keyword.trim().length < 2) {
    return 'ℹ️ Masukkan kata kunci pencarian minimal 2 karakter.\nContoh: <code>/cari 0812</code> atau <code>/cari Dimas</code>';
  }

  const cleanKw = keyword.trim();
  try {
    // 1. Cari di tabel bookings
    const { data: bookings } = await supabase
      .from('bookings')
      .select('id, customer_name, customer_phone, service_name, barber_name, date, time, total_price, booking_status, payment_status')
      .or(`customer_name.ilike.%${cleanKw}%,customer_phone.ilike.%${cleanKw}%,id.ilike.%${cleanKw}%`)
      .order('created_at', { ascending: false })
      .limit(5);

    if (bookings && bookings.length > 0) {
      let msg = `🔎 <b>HASIL PENCARIAN PELANGGAN ("${cleanKw}"):</b>\n━━━━━━━━━━━━━━━━━━━\n`;
      bookings.forEach((b, idx) => {
        const lunas = b.payment_status === 'PAID' ? '✅ Lunas (QRIS)' : '⏳ Belum Bayar';
        msg += `<b>${idx + 1}. ${b.customer_name || 'Pelanggan'}</b> (<code>${b.customer_phone || '-'}</code>)\n`;
        msg += `   💈 Barber: ${b.barber_name || '-'}\n`;
        msg += `   ✂️ Layanan: ${b.service_name || '-'}\n`;
        msg += `   📅 Jadwal: ${b.date || '-'} jam ${b.time || '-'} WIB\n`;
        msg += `   💰 Rp ${(Number(b.total_price) || 0).toLocaleString('id-ID')} [${lunas}]\n`;
        msg += `   📌 Status Booking: <b>${b.booking_status || 'CONFIRMED'}</b>\n\n`;
      });
      return msg;
    }

    // 2. Fallback: Cari di tabel qris_payments
    const { data: qrisList } = await supabase
      .from('qris_payments')
      .select('reference_id, customer_name, total_amount, status, created_at')
      .or(`customer_name.ilike.%${cleanKw}%,reference_id.ilike.%${cleanKw}%`)
      .order('created_at', { ascending: false })
      .limit(5);

    if (qrisList && qrisList.length > 0) {
      let msg = `🔎 <b>HASIL DITEMUKAN PADA TAGIHAN QRIS ("${cleanKw}"):</b>\n━━━━━━━━━━━━━━━━━━━\n`;
      qrisList.forEach((q, idx) => {
        msg += `<b>${idx + 1}. ${q.customer_name || 'Pelanggan'}</b>\n`;
        msg += `   🔖 Ref: <code>${q.reference_id}</code>\n`;
        msg += `   💰 Rp ${(Number(q.total_amount) || 0).toLocaleString('id-ID')}\n`;
        msg += `   📌 Status: <b>${q.status}</b>\n\n`;
      });
      return msg;
    }

    return `🔍 Tidak ditemukan data booking atau pembayaran dengan kata kunci <b>"${cleanKw}"</b>.`;
  } catch (e) {
    return `❌ Gagal mencari data: ${e.message}`;
  }
}

async function getStatusText(supabase) {
  let supabaseStatus = 'DISCONNECTED';
  let latencyMs = '-';
  if (supabase) {
    const started = Date.now();
    try {
      const { error } = await supabase
        .from('qris_payments')
        .select('reference_id', { head: true, count: 'exact' })
        .limit(1);
      latencyMs = `${Date.now() - started}ms`;
      supabaseStatus = error ? 'ERROR' : 'CONNECTED';
    } catch {
      supabaseStatus = 'ERROR';
    }
  }

  const groupId = getGroupId();
  return (
    `🏓 <b>STATUS SERVER &amp; SUPABASE E-KeCukur</b>\n` +
    `━━━━━━━━━━━━━━━━━━━\n` +
    `• <b>Telegram Bot:</b> ONLINE (Vercel Serverless 24/7)\n` +
    `• <b>Backend API:</b> ONLINE (https://ecukur.biz.id)\n` +
    `• <b>Supabase DB:</b> ${supabaseStatus} (${latencyMs})\n` +
    `• <b>Target Alert Grup:</b> <code>${groupId}</code>\n` +
    `• <b>Jam Server:</b> ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`
  );
}

async function getRingkasanText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  const range = jakartaDateRange();

  try {
    const [
      { count: activeBarbers },
      { count: suspendedBarbers },
      { data: todayBookings },
      { count: qrisPaidToday },
      { count: qrisPendingToday }
    ] = await Promise.all([
      supabase.from('barbers').select('id', { count: 'exact', head: true }).eq('account_status', 'ACTIVE'),
      supabase.from('barbers').select('id', { count: 'exact', head: true }).neq('account_status', 'ACTIVE'),
      supabase
        .from('bookings')
        .select('total_price, booking_status, payment_status, booking_source')
        .gte('created_at', range.start)
        .lt('created_at', range.end),
      supabase
        .from('qris_payments')
        .select('reference_id', { count: 'exact', head: true })
        .eq('status', 'PAID')
        .gte('created_at', range.start)
        .lt('created_at', range.end),
      supabase
        .from('qris_payments')
        .select('reference_id', { count: 'exact', head: true })
        .eq('status', 'PENDING')
        .gte('created_at', range.start)
        .lt('created_at', range.end)
    ]);

    const paidTodayList = (todayBookings || []).filter(
      (b) =>
        b.payment_status === 'PAID' ||
        ['CONFIRMED', 'COMPLETED'].includes(String(b.booking_status || '').toUpperCase())
    );
    const omsetHariIni = paidTodayList.reduce((acc, b) => acc + (Number(b.total_price) || 0), 0);
    const walkInToday = paidTodayList.filter((b) => b.booking_source === 'WALK_IN').length;
    const onlineToday = paidTodayList.length - walkInToday;

    return (
      `📊 <b>RINGKASAN PLATFORM (${range.date})</b>\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `💈 <b>Barber Aktif:</b> ${activeBarbers || 0} | <b>Suspended:</b> ${suspendedBarbers || 0}\n` +
      `📅 <b>Transaksi Hari Ini:</b> ${paidTodayList.length} (${onlineToday} Online • ${walkInToday} Walk-In)\n` +
      `💰 <b>Omset Hari Ini:</b> <b>${formatRupiah(omsetHariIni)}</b>\n` +
      `💳 <b>QRIS Hari Ini:</b> ✅ ${qrisPaidToday || 0} Lunas | ⏳ ${qrisPendingToday || 0} Pending\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `Ketik <code>/omset</code> atau <code>/pending</code> untuk detail.`
    );
  } catch (e) {
    return `❌ Gagal memuat ringkasan: ${escapeHtml(e.message)}`;
  }
}

async function getOmsetReportText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  try {
    const range = jakartaDateRange();
    const todayStartMs = new Date(range.start).getTime();
    const sevenDaysStart = new Date(todayStartMs - 6 * 24 * 60 * 60 * 1000).toISOString();
    const nowJkt = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const monthStartUtc = new Date(Date.UTC(nowJkt.getUTCFullYear(), nowJkt.getUTCMonth(), 1) - 7 * 60 * 60 * 1000).toISOString();

    const queryStart = sevenDaysStart < monthStartUtc ? sevenDaysStart : monthStartUtc;
    const { data, error } = await supabase
      .from('bookings')
      .select('total_price, payment_method, payment_status, booking_status, booking_source, created_at')
      .gte('created_at', queryStart);

    if (error) throw error;

    const paid = (data || []).filter(
      (b) =>
        b.payment_status === 'PAID' ||
        ['CONFIRMED', 'COMPLETED'].includes(String(b.booking_status || '').toUpperCase())
    );

    const calc = (sinceIso) => {
      const subset = paid.filter((b) => String(b.created_at || '') >= sinceIso);
      const total = subset.reduce((s, b) => s + (Number(b.total_price) || 0), 0);
      const qris = subset.filter((b) => b.payment_method === 'QRIS').reduce((s, b) => s + (Number(b.total_price) || 0), 0);
      const cash = total - qris;
      return { count: subset.length, total, qris, cash };
    };

    const todayStats = calc(range.start);
    const weekStats = calc(sevenDaysStart);
    const monthStats = calc(monthStartUtc);

    return (
      `💰 <b>LAPORAN OMSET E-KeCukur</b>\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `📅 <b>Hari Ini (${range.date}):</b>\n` +
      `   Total: <b>${formatRupiah(todayStats.total)}</b> (${todayStats.count} trx)\n` +
      `   QRIS: ${formatRupiah(todayStats.qris)} • Tunai: ${formatRupiah(todayStats.cash)}\n\n` +
      `📆 <b>7 Hari Terakhir:</b>\n` +
      `   Total: <b>${formatRupiah(weekStats.total)}</b> (${weekStats.count} trx)\n` +
      `   QRIS: ${formatRupiah(weekStats.qris)} • Tunai: ${formatRupiah(weekStats.cash)}\n\n` +
      `🗓️ <b>Bulan Ini:</b>\n` +
      `   Total: <b>${formatRupiah(monthStats.total)}</b> (${monthStats.count} trx)\n` +
      `   QRIS: ${formatRupiah(monthStats.qris)} • Tunai: ${formatRupiah(monthStats.cash)}`
    );
  } catch (e) {
    return `❌ Gagal memuat laporan omset: ${escapeHtml(e.message)}`;
  }
}

async function getBarbersListText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  try {
    const { data, error } = await supabase
      .from('barbers')
      .select('id, name, slug, plan, account_status, plan_expires_at, created_at')
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) throw error;
    if (!data || data.length === 0) return 'Belum ada barber terdaftar.';

    let msg = `💈 <b>DAFTAR BARBER TERDAFTAR (${data.length}):</b>\n━━━━━━━━━━━━━━━━━━━\n`;
    data.forEach((b, idx) => {
      const statusIcon = (b.account_status || 'ACTIVE') === 'ACTIVE' ? '🟢' : '⛔';
      const plan = String(b.plan || 'free').toUpperCase();
      let sisaStr = 'Gratis';
      if (plan !== 'FREE') {
        if (!b.plan_expires_at) {
          sisaStr = 'Manual';
        } else {
          const days = Math.ceil((new Date(b.plan_expires_at).getTime() - Date.now()) / 86400000);
          sisaStr = days <= 0 ? 'Habis' : `${days} hari`;
        }
      }
      msg += `${idx + 1}. ${statusIcon} <b>${escapeHtml(b.name)}</b> (<code>/${escapeHtml(b.slug || b.id)}</code>)\n`;
      msg += `   📦 ${plan} • ⏳ ${sisaStr} • ID: <code>${String(b.id).slice(0, 8)}</code>\n`;
    });
    return msg;
  } catch (e) {
    return `❌ Gagal memuat daftar barber: ${escapeHtml(e.message)}`;
  }
}

async function getApprovalQueueText(supabase) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  try {
    const { data, error } = await supabase
      .from('barbers')
      .select('id, name, slug, account_status, location_city')
      .neq('account_status', 'ACTIVE')
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) throw error;
    if (!data || data.length === 0) {
      return '✅ Semua barber sudah berstatus ACTIVE. Tidak ada yang menunggu persetujuan.';
    }

    let msg = `🛡️ <b>BARBER MENUNGGU PERSETUJUAN / SUSPENDED (${data.length}):</b>\n━━━━━━━━━━━━━━━━━━━\n`;
    data.forEach((b, idx) => {
      msg += `${idx + 1}. <b>${escapeHtml(b.name)}</b> (${escapeHtml(b.location_city || '-')})\n`;
      msg += `   Status: <b>${escapeHtml(b.account_status || 'SUSPENDED')}</b> • ID: <code>${String(b.id).slice(0, 8)}</code>\n`;
      msg += `   Aktifkan: <code>/setujui ${String(b.id).slice(0, 8)}</code>\n\n`;
    });
    return msg;
  } catch (e) {
    return `❌ Gagal memuat daftar approval: ${escapeHtml(e.message)}`;
  }
}

async function approveBarberById(supabase, idQuery) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  const q = String(idQuery || '').trim();
  if (!q) return 'ℹ️ Masukkan ID atau slug barber.\nContoh: <code>/setujui 5ca20725</code>';

  try {
    const { data: barbers, error } = await supabase
      .from('barbers')
      .select('id, name, slug, account_status')
      .limit(100);
    if (error) throw error;

    const match = (barbers || []).find(
      (b) =>
        String(b.id).toLowerCase() === q.toLowerCase() ||
        String(b.id).toLowerCase().startsWith(q.toLowerCase()) ||
        String(b.slug || '').toLowerCase() === q.toLowerCase()
    );

    if (!match) {
      return `❌ Barber dengan ID/slug <code>${escapeHtml(q)}</code> tidak ditemukan.`;
    }

    const { error: updErr } = await supabase
      .from('barbers')
      .update({ account_status: 'ACTIVE' })
      .eq('id', match.id);
    if (updErr) throw updErr;

    return `✅ Barber <b>${escapeHtml(match.name)}</b> (<code>/${escapeHtml(match.slug || match.id)}</code>) berhasil diaktifkan!`;
  } catch (e) {
    return `❌ Gagal mengaktifkan barber: ${escapeHtml(e.message)}`;
  }
}

async function getOrderDetailText(supabase, idQuery) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  const q = String(idQuery || '').trim();
  if (!q) return 'ℹ️ Masukkan ID booking atau reference QRIS.\nContoh: <code>/order a0dfba</code>';

  try {
    // 1. Cek di qris_payments dulu jika mirip reference_id
    const { data: qrisList } = await supabase
      .from('qris_payments')
      .select('reference_id, total_amount, status, created_at, paid_at, type, booking_id, customer_name')
      .ilike('reference_id', `%${q}%`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (qrisList && qrisList.length > 0) {
      const p = qrisList[0];
      const createdTime = new Date(p.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
      const paidTime = p.paid_at ? new Date(p.paid_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-';
      return (
        `🔍 <b>DETAIL TRANSAKSI QRIS</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Reference:</b> <code>${escapeHtml(p.reference_id)}</code>\n` +
        `• <b>Pelanggan:</b> ${escapeHtml(p.customer_name || '-')}\n` +
        `• <b>Status:</b> ${p.status === 'PAID' ? '✅ LUNAS (PAID)' : escapeHtml(p.status)}\n` +
        `• <b>Nominal:</b> ${formatRupiah(p.total_amount)}\n` +
        `• <b>Tipe:</b> ${escapeHtml(p.type || 'BOOKING')}\n` +
        `• <b>Dibuat:</b> ${createdTime} WIB\n` +
        `• <b>Lunas:</b> ${paidTime} WIB\n` +
        (p.status === 'PENDING' ? `\nVerifikasi manual: <code>/verif ${escapeHtml(p.reference_id)}</code>` : '')
      );
    }

    // 2. Cek di bookings (exact atau suffix/prefix match)
    const { data: bookingsList, error } = await supabase
      .from('bookings')
      .select('id, customer_name, customer_phone, barber_name, capster_name, service_name, booking_date, start_time, total_price, booking_status, payment_method, payment_status, booking_source')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;

    const b = (bookingsList || []).find(
      (item) =>
        String(item.id).toLowerCase() === q.toLowerCase() ||
        String(item.id).toLowerCase().startsWith(q.toLowerCase()) ||
        String(item.id).toLowerCase().endsWith(q.toLowerCase())
    );

    if (!b) {
      return `❌ Pesanan / tagihan dengan ID <code>${escapeHtml(q)}</code> tidak ditemukan.`;
    }

    const shortId = String(b.id).slice(-6).toUpperCase();
    return (
      `🔍 <b>DETAIL RESERVASI #${shortId}</b>\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `• <b>ID:</b> <code>${escapeHtml(b.id)}</code>\n` +
      `• <b>Pelanggan:</b> ${escapeHtml(b.customer_name || '-')} (<code>${escapeHtml(b.customer_phone || '-')}</code>)\n` +
      `• <b>Barber:</b> ${escapeHtml(b.barber_name || '-')}${b.capster_name ? ` (${escapeHtml(b.capster_name)})` : ''}\n` +
      `• <b>Layanan:</b> ${escapeHtml(b.service_name || '-')}\n` +
      `• <b>Jadwal:</b> ${escapeHtml(b.booking_date || '-')} ${escapeHtml(String(b.start_time || '').slice(0, 5))} WIB\n` +
      `• <b>Sumber:</b> ${b.booking_source === 'WALK_IN' ? 'Walk-In' : 'Online'}\n` +
      `• <b>Nominal:</b> ${formatRupiah(b.total_price)} (${escapeHtml(b.payment_method || 'QRIS')})\n` +
      `• <b>Status:</b> ${escapeHtml(b.booking_status)} | <b>Bayar:</b> ${escapeHtml(b.payment_status)}\n` +
      (b.payment_status !== 'PAID' ? `\nVerifikasi lunas: <code>/verif ${shortId}</code>` : '')
    );
  } catch (e) {
    return `❌ Gagal mencari detail pesanan: ${escapeHtml(e.message)}`;
  }
}

async function verifyPaymentDirect(supabase, idQuery, adminId) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  const q = String(idQuery || '').trim();
  if (!q) return 'ℹ️ Masukkan ID booking atau reference QRIS.\nContoh: <code>/verif ECK-Q-123456</code>';

  try {
    const { data: qrisMatches } = await supabase
      .from('qris_payments')
      .select('id, reference_id, total_amount, base_amount, status, type, booking_id, barber_id, customer_name')
      .ilike('reference_id', `%${q}%`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (qrisMatches && qrisMatches.length > 0) {
      const target = qrisMatches[0];
      if (target.status === 'PAID') {
        return `ℹ️ Tagihan <code>${escapeHtml(target.reference_id)}</code> sudah berstatus <b>PAID</b> sebelumnya.`;
      }

      const paidAtIso = new Date().toISOString();
      const { error: qrisUpdErr } = await supabase
        .from('qris_payments')
        .update({
          status: 'PAID',
          paid_at: paidAtIso,
          raw_notification: JSON.stringify({ verified_by: 'telegram_admin', admin_id: adminId || 'admin', verified_at: paidAtIso })
        })
        .eq('reference_id', target.reference_id);
      if (qrisUpdErr) throw qrisUpdErr;

      // 1. Jika pembayaran BOOKING, konfirmasi booking
      if (target.booking_id) {
        await supabase
          .from('bookings')
          .update({
            payment_status: 'PAID',
            booking_status: 'CONFIRMED',
            updated_at: paidAtIso
          })
          .eq('id', target.booking_id);
      }

      // 2. Jika pembayaran TIP, tambahkan ke saldo & riwayat tip barber
      if (target.type === 'TIP' && target.barber_id) {
        const { data: barberRow } = await supabase
          .from('barbers')
          .select('id, tip_balance, tips_history')
          .eq('id', target.barber_id)
          .maybeSingle();

        if (barberRow) {
          const tipAmount = Number(target.base_amount || target.total_amount) || 0;
          const tipItem = {
            id: `tip-${target.id || target.reference_id}`,
            date: paidAtIso,
            customerName: target.customer_name || 'Pelanggan Setia',
            amount: tipAmount,
            coffeeLabel: 'Kopi',
            message: 'Tip masuk via Verifikasi Admin Telegram',
            method: 'Payment Gateway QRIS'
          };
          const prevHistory = Array.isArray(barberRow.tips_history) ? barberRow.tips_history : [];
          await supabase
            .from('barbers')
            .update({
              tip_balance: (Number(barberRow.tip_balance) || 0) + tipAmount,
              tips_history: [tipItem, ...prevHistory]
            })
            .eq('id', barberRow.id);
        }
      }

      // 3. Jika pembayaran PLAN_* (Upgrade Paket Barber)
      if (typeof target.type === 'string' && target.type.startsWith('PLAN_') && target.barber_id) {
        const parts = target.type.split('_');
        const targetPlan = (parts[1] || 'capster').toLowerCase();
        const monthsMatch = target.type.match(/_(\d+)M$/);
        const durationMonths = monthsMatch ? parseInt(monthsMatch[1], 10) : 1;

        const { data: currentB } = await supabase
          .from('barbers')
          .select('id, plan_expires_at, features')
          .eq('id', target.barber_id)
          .maybeSingle();

        if (currentB) {
          const currentExp = currentB.plan_expires_at || currentB.features?.planExpiresAt;
          const baseDate = currentExp && new Date(currentExp) > new Date() ? new Date(currentExp) : new Date();
          baseDate.setDate(baseDate.getDate() + durationMonths * 30);
          const newExpiresAt = baseDate.toISOString();

          await supabase
            .from('barbers')
            .update({
              plan: targetPlan,
              plan_expires_at: newExpiresAt,
              features: {
                ...(currentB.features || {}),
                planExpiresAt: newExpiresAt
              }
            })
            .eq('id', currentB.id);
        }
      }

      return `✅ Pembayaran <code>${escapeHtml(target.reference_id)}</code> (${formatRupiah(target.total_amount)}) berhasil diverifikasi <b>LUNAS</b>!`;
    }

    // Fallback: verifikasi langsung di bookings berdasarkan ID/short ID
    const { data: bookingsList } = await supabase
      .from('bookings')
      .select('id, customer_name, total_price, payment_status, booking_status')
      .order('created_at', { ascending: false })
      .limit(100);

    const bookingMatch = (bookingsList || []).find(
      (b) =>
        String(b.id).toLowerCase() === q.toLowerCase() ||
        String(b.id).toLowerCase().startsWith(q.toLowerCase()) ||
        String(b.id).toLowerCase().endsWith(q.toLowerCase())
    );

    if (!bookingMatch) {
      return `❌ Tidak ditemukan tagihan QRIS atau booking dengan ID <code>${escapeHtml(q)}</code>.`;
    }

    if (bookingMatch.payment_status === 'PAID') {
      return `ℹ️ Booking <code>${escapeHtml(bookingMatch.id)}</code> sudah berstatus <b>PAID</b>.`;
    }

    const { error: updErr } = await supabase
      .from('bookings')
      .update({
        payment_status: 'PAID',
        booking_status: bookingMatch.booking_status === 'PENDING_PAYMENT' ? 'CONFIRMED' : bookingMatch.booking_status,
        updated_at: new Date().toISOString()
      })
      .eq('id', bookingMatch.id);
    if (updErr) throw updErr;

    return `✅ Booking <b>${escapeHtml(bookingMatch.customer_name || '-')}</b> (${formatRupiah(bookingMatch.total_price)}) berhasil diverifikasi <b>LUNAS</b>!`;
  } catch (e) {
    return `❌ Gagal memverifikasi pembayaran: ${escapeHtml(e.message)}`;
  }
}

async function rejectPaymentDirect(supabase, idQuery, adminId) {
  if (!supabase) return '❌ Database Supabase belum terhubung.';
  const q = String(idQuery || '').trim();
  if (!q) return 'ℹ️ Masukkan ID booking atau reference QRIS yang akan ditolak.';

  try {
    const nowIso = new Date().toISOString();
    const { data: qrisMatches } = await supabase
      .from('qris_payments')
      .select('id, reference_id, total_amount, status, type, booking_id, customer_name')
      .ilike('reference_id', `%${q}%`)
      .order('created_at', { ascending: false })
      .limit(1);

    if (qrisMatches && qrisMatches.length > 0) {
      const target = qrisMatches[0];
      if (target.status === 'PAID') {
        return `⚠️ Tagihan <code>${escapeHtml(target.reference_id)}</code> sudah berstatus <b>PAID</b> dan tidak dapat ditolak dari sini.`;
      }
      if (target.status === 'CANCELLED') {
        return `ℹ️ Tagihan <code>${escapeHtml(target.reference_id)}</code> sudah ditolak / dibatalkan sebelumnya.`;
      }

      const { error: qrisErr } = await supabase
        .from('qris_payments')
        .update({
          status: 'CANCELLED',
          raw_notification: JSON.stringify({
            rejected_by: 'telegram_admin',
            admin_id: adminId || 'admin',
            rejected_at: nowIso,
            reason: 'Dana belum ditemukan / ditolak admin via Telegram'
          })
        })
        .eq('reference_id', target.reference_id);
      if (qrisErr) throw qrisErr;

      if (target.booking_id) {
        await supabase
          .from('bookings')
          .update({
            booking_status: 'CANCELLED',
            updated_at: nowIso
          })
          .eq('id', target.booking_id)
          .eq('booking_status', 'PENDING_PAYMENT')
          .neq('payment_status', 'PAID');
      }

      return (
        `❌ <b>[PEMBAYARAN DITOLAK]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Pelanggan:</b> ${escapeHtml(target.customer_name || '-')}\n` +
        `• <b>Nominal:</b> ${formatRupiah(target.total_amount)}\n` +
        `• <b>Ref QRIS:</b> <code>${escapeHtml(target.reference_id)}</code>\n` +
        `• <b>Status Baru:</b> <b>CANCELLED</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Slot jadwal otomatis dibebaskan &amp; layar pelanggan akan menampilkan status Ditolak.</i>`
      );
    }

    // Fallback: cari langsung di tabel bookings jika belum tercatat di qris_payments
    const { data: bookingsList } = await supabase
      .from('bookings')
      .select('id, customer_name, total_price, payment_status, booking_status')
      .order('created_at', { ascending: false })
      .limit(100);

    const bookingMatch = (bookingsList || []).find(
      (b) =>
        String(b.id).toLowerCase() === q.toLowerCase() ||
        String(b.id).toLowerCase().startsWith(q.toLowerCase()) ||
        String(b.id).toLowerCase().endsWith(q.toLowerCase())
    );

    if (!bookingMatch) {
      return `❌ Tidak ditemukan tagihan QRIS atau booking dengan ID <code>${escapeHtml(q)}</code>.`;
    }
    if (bookingMatch.payment_status === 'PAID') {
      return `⚠️ Booking <code>${escapeHtml(bookingMatch.id)}</code> sudah berstatus <b>PAID</b> dan tidak dapat ditolak.`;
    }

    await supabase
      .from('bookings')
      .update({ booking_status: 'CANCELLED', updated_at: nowIso })
      .eq('id', bookingMatch.id)
      .neq('payment_status', 'PAID');

    return (
      `❌ <b>[BOOKING DITOLAK]</b>\n` +
      `• <b>Pelanggan:</b> ${escapeHtml(bookingMatch.customer_name || '-')}\n` +
      `• <b>Nominal:</b> ${formatRupiah(bookingMatch.total_price)}\n` +
      `• <b>ID:</b> <code>${escapeHtml(bookingMatch.id)}</code>\n` +
      `<i>Booking dibatalkan &amp; slot jam dibuka kembali.</i>`
    );
  } catch (e) {
    return `❌ Gagal menolak pembayaran: ${escapeHtml(e.message)}`;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // ─── 1. SETUP / STATUS VIA GET REQUEST ───
  if (req.method === 'GET') {
    const action = req.query.action;
    const token = getBotToken();

    if (action === 'set') {
      const webhookUrl = `https://ecukur.biz.id/api/telegram/webhook`;
      const tgRes = await fetch(
        `https://api.telegram.org/bot${token}/setWebhook?url=${encodeURIComponent(webhookUrl)}`
      );
      const data = await tgRes.json();
      return res.status(200).json({
        success: data.ok,
        message: data.description || 'Webhook set result',
        webhookUrl,
        telegramResponse: data
      });
    }

    if (action === 'info') {
      const tgRes = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
      const data = await tgRes.json();
      return res.status(200).json(data);
    }

    return res.status(200).json({
      status: 'active',
      service: 'ecukur-telegram-webhook',
      mode: 'Vercel Serverless (24/7 Always ON)'
    });
  }

  // ─── 2. HANDLE TELEGRAM UPDATE VIA POST ───
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Security: Validasi X-Telegram-Bot-Api-Secret-Token jika TELEGRAM_WEBHOOK_SECRET dikonfigurasi
  const expectedWebhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (expectedWebhookSecret) {
    const providedWebhookSecret = (req.headers['x-telegram-bot-api-secret-token'] || '').trim();
    if (providedWebhookSecret !== expectedWebhookSecret) {
      return res.status(401).json({ error: 'Unauthorized: Invalid Telegram webhook secret token' });
    }
  }

  let update = req.body;
  if (typeof update === 'string') {
    try {
      update = JSON.parse(update);
    } catch {
      return res.status(400).send('Invalid JSON');
    }
  }

  const supabase = makeSupabaseClient();
  const adminIds = getAdminIds();

  // ─── A. INTERCEPT INLINE KEYBOARD CALLBACK QUERIES (FITUR #2) ───
  if (update?.callback_query) {
    const cb = update.callback_query;
    const fromId = String(cb.from?.id || '');
    const chatId = cb.message?.chat?.id || fromId;
    const data = cb.data;

    await answerCallbackQuery(cb.id);

    if (!adminIds.includes(fromId)) {
      await sendTelegramMessage(chatId, '⚠️ Hanya admin yang dapat menggunakan menu ini.');
      return res.status(200).json({ ok: true });
    }

    if (data === 'cb_ringkasan' || data === 'cb_today') {
      const text = await getRingkasanText(supabase);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (data === 'cb_omset') {
      const text = await getOmsetReportText(supabase);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (data === 'cb_barber') {
      const text = await getBarbersListText(supabase);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (data === 'cb_pending') {
      const text = await getPendingPaymentsText(supabase);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (data === 'cb_transactions') {
      const text = await getRecentTransactionsText(supabase);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (data === 'cb_withdrawals') {
      const text = await getWithdrawalsText(supabase);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (data === 'cb_status') {
      const text = await getStatusText(supabase);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (typeof data === 'string' && data.startsWith('cb_verif:')) {
      const ref = data.slice('cb_verif:'.length).trim();
      const text = await verifyPaymentDirect(supabase, ref, fromId);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (typeof data === 'string' && data.startsWith('cb_reject:')) {
      const ref = data.slice('cb_reject:'.length).trim();
      const text = await rejectPaymentDirect(supabase, ref, fromId);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    if (typeof data === 'string' && data.startsWith('cb_order:')) {
      const ref = data.slice('cb_order:'.length).trim();
      const text = await getOrderDetailText(supabase, ref);
      await sendTelegramMessage(chatId, text, 'HTML', inlineKeyboardMain);
      return res.status(200).json({ ok: true });
    }

    return res.status(200).json({ ok: true });
  }

  // ─── B. HANDLE REGULAR TEXT MESSAGES ───
  const message = update?.message || update?.edited_message || update?.channel_post;
  if (!message || !message.text) {
    return res.status(200).json({ ok: true });
  }

  const chatId = message.chat.id;
  const fromUser = message.from;
  const fromUserId = fromUser ? String(fromUser.id) : '';
  const isAdmin = adminIds.includes(fromUserId);
  const text = message.text.trim();

  // Pisahkan perintah dan argumen
  const parts = text.split(/\s+/);
  const command = (parts[0] || '').toLowerCase().replace(/@.+$/, '');
  const args = parts.slice(1).join(' ').trim();
  const arg1 = parts[1] || '';

  if (!command.startsWith('/')) {
    return res.status(200).json({ ok: true });
  }

  // ─── /start & /help ───
  if (command === '/start' || command === '/help' || command === '/menu') {
    const helpMsg =
      `💈 <b>BOT KONTROL INTERNAL E-KeCukur (BARBER &amp; MORE)</b>\n\n` +
      `📊 <b>Monitoring &amp; Laporan:</b>\n` +
      `• <code>/ringkasan</code> — Ringkasan platform &amp; omset hari ini\n` +
      `• <code>/omset</code> — Laporan omset (Hari ini, 7 hari, Bulan ini)\n` +
      `• <code>/barber</code> — Daftar barber/studio terdaftar &amp; sisa langganan\n` +
      `• <code>/withdraw</code> — Antrean penarikan saldo barber\n\n` +
      `💳 <b>Verifikasi &amp; Reservasi:</b>\n` +
      `• <code>/pending</code> — Pembayaran QRIS menunggu verifikasi\n` +
      `• <code>/order id</code> — Detail reservasi/pembayaran (contoh: <code>/order a0dfba</code>)\n` +
      `• <code>/verif id</code> — Verifikasi lunas pembayaran langsung\n\n` +
      `🛡️ <b>Kontrol Platform &amp; Approval:</b>\n` +
      `• <code>/approval</code> — Barber menunggu persetujuan / suspended\n` +
      `• <code>/setujui id</code> — Aktifkan barber baru\n` +
      `• <code>/ping</code> — Cek koneksi server &amp; Supabase\n` +
      `• <code>/myid</code> — Lihat Chat ID Telegram`;

    await sendTelegramMessage(chatId, helpMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /myid & /groupid ───
  if (command === '/myid' || command === '/groupid') {
    await sendTelegramMessage(
      chatId,
      `📍 <b>Info ID Telegram</b>\n• Chat ID: <code>${chatId}</code>\n• User ID: <code>${fromUserId || '-'}</code>`,
      'HTML'
    );
    return res.status(200).json({ ok: true });
  }

  // Validasi Admin untuk perintah sensitif lainnya
  if (!isAdmin) {
    await sendTelegramMessage(
      chatId,
      `⚠️ Perintah ini hanya dapat diakses oleh Admin resmi ecukur.\nID Telegram kamu: <code>${fromUserId || 'Tidak terdeteksi'}</code>`,
      'HTML'
    );
    return res.status(200).json({ ok: true });
  }

  // ─── /ping & /status ───
  if (command === '/ping' || command === '/status' || command === '/health') {
    const statusMsg = await getStatusText(supabase);
    await sendTelegramMessage(chatId, statusMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /ringkasan & /today ───
  if (command === '/ringkasan') {
    const msg = await getRingkasanText(supabase);
    await sendTelegramMessage(chatId, msg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  if (command === '/today') {
    const todayMsg = await getTodaySummaryText(supabase);
    await sendTelegramMessage(chatId, todayMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /omset ───
  if (command === '/omset') {
    const omsetMsg = await getOmsetReportText(supabase);
    await sendTelegramMessage(chatId, omsetMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /barber & /toko ───
  if (command === '/barber' || command === '/toko') {
    const barberMsg = await getBarbersListText(supabase);
    await sendTelegramMessage(chatId, barberMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /approval & /setujui ───
  if (command === '/approval') {
    const appMsg = await getApprovalQueueText(supabase);
    await sendTelegramMessage(chatId, appMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  if (command === '/setujui') {
    const resMsg = await approveBarberById(supabase, arg1);
    await sendTelegramMessage(chatId, resMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /order & /verif ───
  if (command === '/order') {
    const orderMsg = await getOrderDetailText(supabase, arg1);
    await sendTelegramMessage(chatId, orderMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  if (command === '/verif') {
    const verifMsg = await verifyPaymentDirect(supabase, arg1, fromUserId);
    await sendTelegramMessage(chatId, verifMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /pending ───
  if (command === '/pending') {
    const pendingMsg = await getPendingPaymentsText(supabase);
    await sendTelegramMessage(chatId, pendingMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /failed ───
  if (command === '/failed') {
    const failedMsg = await getFailedPaymentsText(supabase);
    await sendTelegramMessage(chatId, failedMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /balance ───
  if (command === '/balance') {
    await sendTelegramMessage(
      chatId,
      'ℹ️ Informasi saldo belum tersedia karena sumber saldo resmi belum terhubung. Bot tidak mengestimasi saldo.',
      'HTML'
    );
    return res.status(200).json({ ok: true });
  }

  // ─── /alerts ───
  if (command === '/alerts') {
    await sendTelegramMessage(
      chatId,
      'ℹ️ Riwayat alert belum tersedia karena backend belum memiliki penyimpanan event alert. Bot tidak membuat atau menampilkan riwayat palsu.',
      'HTML'
    );
    return res.status(200).json({ ok: true });
  }

  // ─── /transactions ───
  if (command === '/transactions') {
    const txMsg = await getRecentTransactionsText(supabase);
    await sendTelegramMessage(chatId, txMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /withdraw, /withdrawals & /tarik (FITUR #4) ───
  if (command === '/withdraw' || command === '/withdrawals' || command === '/tarik') {
    const wdMsg = await getWithdrawalsText(supabase);
    await sendTelegramMessage(chatId, wdMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /cari (FITUR #5) ───
  if (command === '/cari' || command === '/search') {
    if (!args) {
      await sendTelegramMessage(
        chatId,
        'ℹ️ Masukkan nomor HP atau nama pelanggan yang ingin dicari.\nContoh: <code>/cari 08123456789</code> atau <code>/cari Dimas</code>',
        'HTML'
      );
      return res.status(200).json({ ok: true });
    }

    const searchMsg = await searchCustomerText(supabase, args);
    await sendTelegramMessage(chatId, searchMsg, 'HTML', inlineKeyboardMain);
    return res.status(200).json({ ok: true });
  }

  // ─── /testgroup ───
  if (command === '/testgroup') {
    const groupId = getGroupId();
    if (!groupId) {
      await sendTelegramMessage(chatId, '❌ TELEGRAM_GROUP_ID belum dikonfigurasi.');
      return res.status(200).json({ ok: true });
    }

    const testRes = await sendTelegramMessage(
      groupId,
      `🔔 <b>[TEST NOTIFIKASI]</b>\nKoneksi bot E-CUKUR ke grup alert Telegram berhasil berfungsi normal!`,
      'HTML'
    );

    if (testRes?.ok) {
      await sendTelegramMessage(chatId, `✓ Pesan tes berhasil dikirim ke grup (ID: ${groupId})`);
    } else {
      await sendTelegramMessage(chatId, `❌ Gagal mengirim ke grup: ${testRes?.description || 'Pastikan bot sudah dimasukkan ke grup!'}`);
    }
    return res.status(200).json({ ok: true });
  }

  // ─── /details <REF> ───
  if (command === '/details') {
    if (!arg1) {
      await sendTelegramMessage(chatId, 'ℹ️ Format salah. Contoh: <code>/details ECK-Q-123456</code>', 'HTML');
      return res.status(200).json({ ok: true });
    }

    if (!supabase) {
      await sendTelegramMessage(chatId, '❌ Supabase belum terkonfigurasi.');
      return res.status(200).json({ ok: true });
    }

    try {
      const { data, error } = await supabase
        .from('qris_payments')
        .select('reference_id,total_amount,status,created_at,paid_at,type,booking_id')
        .eq('reference_id', arg1)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        await sendTelegramMessage(chatId, `❌ Transaksi dengan reference <code>${arg1}</code> tidak ditemukan.`, 'HTML');
        return res.status(200).json({ ok: true });
      }

      const createdTime = new Date(data.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
      const paidTime = data.paid_at ? new Date(data.paid_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-';

      const detailMsg =
        `🔍 <b>DETAIL PEMBAYARAN</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Reference:</b> <code>${data.reference_id}</code>\n` +
        `• <b>Status:</b> ${data.status === 'PAID' ? '✅ LUNAS (PAID)' : data.status}\n` +
        `• <b>Nominal:</b> Rp ${(data.total_amount || 0).toLocaleString('id-ID')}\n` +
        `• <b>Tipe:</b> ${data.type || 'BOOKING'}\n` +
        `• <b>Dibuat:</b> ${createdTime} WIB\n` +
        `• <b>Lunas Pada:</b> ${paidTime} WIB\n`;

      await sendTelegramMessage(chatId, detailMsg, 'HTML', inlineKeyboardMain);
    } catch (e) {
      await sendTelegramMessage(chatId, `❌ Gagal mencari detail pembayaran: ${e.message}`);
    }
    return res.status(200).json({ ok: true });
  }

  // Perintah tidak dikenal
  await sendTelegramMessage(
    chatId,
    `Perintah tidak dikenal. Ketik <code>/help</code> atau pilih menu di bawah.`,
    'HTML',
    inlineKeyboardMain
  );

  return res.status(200).json({ ok: true });
}
