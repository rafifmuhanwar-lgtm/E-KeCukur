function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const defaultGroupId = (process.env.TELEGRAM_GROUP_ID || '-1004385368403').trim();
  const adminIds = (process.env.TELEGRAM_ADMIN_IDS || '8633836292,7937839852')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!token) {
    return res.status(500).json({ success: false, error: 'TELEGRAM_BOT_TOKEN is not configured on server' });
  }

  try {
    const {
      message,
      chatId,
      type,
      barberName,
      slug,
      email,
      phone,
      customerName,
      amount,
      bankName,
      accountNumber,
      accountHolder,
      referenceId
    } = req.body || {};

    // 1. Keamanan Chat ID: Hanya izinkan pengiriman ke Group ID resmi atau ID Admin resmi
    const allowedChatIds = new Set([defaultGroupId, ...adminIds]);
    const requestedChatId = chatId ? String(chatId).trim() : defaultGroupId;

    if (!allowedChatIds.has(requestedChatId)) {
      return res.status(403).json({ success: false, error: 'Forbidden: Target chatId tidak diizinkan' });
    }

    const nowStr = new Date().toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit'
    });

    let textToSend = '';
    let replyMarkup = null;

    // 2. Template Terstruktur Untuk Semua Notifikasi Internal Admin
    if (type === 'WITHDRAWAL') {
      const cleanAmt = Number(amount) || 0;
      if (cleanAmt <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid withdrawal amount' });
      }

      textToSend =
        `💸 <b>[PENARIKAN SALDO BARBER]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `💈 <b>Barber:</b> ${escapeHtml(barberName || 'Capster E-CUKUR')}\n` +
        `💰 <b>Nominal:</b> <b>Rp ${cleanAmt.toLocaleString('id-ID')}</b>\n` +
        `🏦 <b>Rekening:</b> ${escapeHtml(bankName || 'BCA')} ${escapeHtml(accountNumber || '')} (a.n ${escapeHtml(accountHolder || '')})\n` +
        `🔖 <b>Ref:</b> <code>${escapeHtml(referenceId || 'N/A')}</code>\n` +
        `🕒 <b>Waktu:</b> ${nowStr} WIB\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Segera proses transfer pencairan di Portal Admin.</i>`;

      replyMarkup = {
        inline_keyboard: [
          [
            { text: '💸 Cek Antrean Withdraw', callback_data: 'cb_withdrawals' },
            { text: '🌐 Buka Portal Admin', url: 'https://ecukur.biz.id/admin/dashboard' }
          ]
        ]
      };
    } else if (type === 'NEW_BARBER') {
      textToSend =
        `💈 <b>[PENDAFTARAN BARBER BARU]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Nama Studio/Barber:</b> ${escapeHtml(barberName || '-')}\n` +
        `• <b>Link Bio:</b> ecukur.biz.id/${escapeHtml(slug || '-')}\n` +
        `• <b>Email:</b> ${escapeHtml(email || '-')}\n` +
        `• <b>No. HP/WA:</b> ${escapeHtml(phone || '-')}\n` +
        `• <b>Waktu:</b> ${nowStr} WIB\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Barber baru telah bergabung di platform E-CUKUR.</i>`;

      replyMarkup = {
        inline_keyboard: [
          [{ text: '🌐 Kelola di Portal Admin', url: 'https://ecukur.biz.id/admin/dashboard' }]
        ]
      };
    } else if (type === 'PAYMENT_EXPIRED') {
      const cleanAmt = Number(amount) || 0;
      textToSend =
        `⚠️ <b>[TRANSFER MASUK EXPIRED &gt; 15 MENIT]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || 'Pelanggan')}\n` +
        `• <b>Nominal:</b> <b>Rp ${cleanAmt.toLocaleString('id-ID')}</b>\n` +
        `• <b>Ref QRIS:</b> <code>${escapeHtml(referenceId || 'N/A')}</code>\n` +
        `• <b>Waktu Masuk:</b> ${nowStr} WIB\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Tagihan sudah kedaluwarsa saat dana masuk. Periksa mutasi &amp; verifikasi manual jika valid:</i>`;

      if (referenceId) {
        replyMarkup = {
          inline_keyboard: [
            [
              { text: '✅ Verif Lunas Manual', callback_data: `cb_verif:${String(referenceId).slice(0, 50)}` },
              { text: '🔍 Cek Detail', callback_data: `cb_order:${String(referenceId).slice(0, 50)}` }
            ]
          ]
        };
      }
    } else if (message && typeof message === 'string') {
      // Jika pesan custom dikirim, wajibkan API Key internal untuk mencegah pembajakan pesan
      const authHeader = req.headers['x-api-key'] || req.headers.authorization;
      const expectedSecret = process.env.QRIS_WEBHOOK_SECRET || process.env.ADMIN_SECRET_KEY;
      if (expectedSecret && authHeader !== expectedSecret && authHeader !== `Bearer ${expectedSecret}`) {
        return res.status(401).json({ success: false, error: 'Unauthorized: Custom message requires authorization' });
      }
      textToSend = message.slice(0, 1000);
    } else {
      return res.status(400).json({ success: false, error: 'Valid notification type is required' });
    }

    const payload = {
      chat_id: requestedChatId,
      text: textToSend,
      parse_mode: 'HTML'
    };

    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }

    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const result = await response.json();
    return res.status(response.ok ? 200 : 400).json({ success: response.ok, result });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

