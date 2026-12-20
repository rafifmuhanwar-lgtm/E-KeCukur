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
      proofCategory,
      barberName,
      slug,
      email,
      phone,
      customerName,
      customerPhone,
      bookingId,
      serviceName,
      bookingMode,
      scheduleText,
      baseAmount,
      uniqueCode,
      date,
      time,
      reason,
      status,
      isMaintenanceActive,
      maintenanceMessage,
      amount,
      bankName,
      accountNumber,
      accountHolder,
      referenceId,
      proofUrl,
      imageBase64
    } = req.body || {};

    // 0. Handle Upload Bukti Transfer QRIS langsung lewat /api/telegram/notify
    if (type === 'SUBMIT_PROOF' || Boolean(proofUrl) || Boolean(imageBase64)) {
      const targetRef = String(referenceId || bookingId || '').trim();
      if (!targetRef) {
        return res.status(400).json({
          success: false,
          message: 'Reference ID atau Booking ID wajib disertakan.'
        });
      }

      const nowWib = new Date().toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit'
      });
      const categoryLabel = proofCategory || (type !== 'SUBMIT_PROOF' ? type : 'BOOKING');
      const modeLabel = bookingMode === 'home_service' ? 'Home Service' : bookingMode === 'studio' ? 'Datang ke Studio' : '';
      const scheduleLine = scheduleText || [date, time ? `${time} WIB` : ''].filter(Boolean).join(' • ');
      const detailLines = [
        `• <b>Tipe:</b> ${escapeHtml(categoryLabel)}${modeLabel ? ` (${modeLabel})` : ''}`,
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || 'Pelanggan')}${customerPhone ? ` (${escapeHtml(customerPhone)})` : ''}`,
        barberName ? `• <b>Barber:</b> ${escapeHtml(barberName)}` : '',
        serviceName ? `• <b>Layanan:</b> ${escapeHtml(serviceName)}` : '',
        scheduleLine ? `• <b>Jadwal:</b> ${escapeHtml(scheduleLine)}` : '',
        Number(baseAmount || 0) > 0 && Number(uniqueCode || 0) > 0
          ? `• <b>Rincian:</b> Rp ${Number(baseAmount).toLocaleString('id-ID')} + kode unik <b>${escapeHtml(uniqueCode)}</b>`
          : '',
        `• <b>Cek Mutasi Sebesar:</b> <b>Rp ${(Number(amount) || 0).toLocaleString('id-ID')}</b>`,
        `• <b>Ref / ID:</b> <code>${escapeHtml(targetRef)}</code>`,
        `• <b>Waktu Kirim:</b> ${nowWib} WIB`
      ].filter(Boolean).join('\n');

      const caption =
        `🧾 <b>[BUKTI TRANSFER MANUAL]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `${detailLines}\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Cek mutasi &amp; foto bukti di atas sebelum memilih tindakan:</i>`;

      const safeCbRef = targetRef.slice(0, 50);
      const replyMarkupObj = {
        inline_keyboard: [
          [
            { text: '✅ Verif Lunas', callback_data: `cb_verif:${safeCbRef}` },
            { text: '❌ Tolak / Belum Masuk', callback_data: `cb_reject:${safeCbRef}` }
          ],
          [
            { text: '🔍 Cek Detail', callback_data: `cb_order:${safeCbRef}` }
          ]
        ]
      };

      // Mode A: Jika gambar sudah tersimpan di Supabase Storage (ringan & cepat)
      if (proofUrl && typeof proofUrl === 'string' && /^https?:\/\//i.test(proofUrl)) {
        const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: defaultGroupId,
            photo: proofUrl,
            caption,
            parse_mode: 'HTML',
            reply_markup: replyMarkupObj
          })
        });
        const tgData = await tgRes.json().catch(() => ({}));

        if (tgRes.ok && tgData?.ok) {
          return res.status(200).json({
            success: true,
            message: 'Bukti transfer berhasil disimpan & dikirim ke admin.'
          });
        }

        // Fallback jika Telegram tidak bisa fetch URL langsung: kirim link foto via sendMessage
        const fallbackRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: defaultGroupId,
            text: `${caption}\n\n🔗 <a href="${escapeHtml(proofUrl)}">Lihat Foto Bukti Transfer</a>`,
            parse_mode: 'HTML',
            reply_markup: replyMarkupObj
          })
        });
        const fallbackData = await fallbackRes.json().catch(() => ({}));
        if (!fallbackRes.ok || !fallbackData?.ok) {
          return res.status(502).json({
            success: false,
            message: fallbackData?.description || tgData?.description || 'Gagal mengirim bukti transfer ke Telegram admin.'
          });
        }
        return res.status(200).json({
          success: true,
          message: 'Bukti transfer berhasil disimpan & dikirim ke admin.'
        });
      }

      // Mode B: Fallback Base64 super-kompres
      if (typeof imageBase64 !== 'string' || !imageBase64.startsWith('data:image/')) {
        return res.status(400).json({
          success: false,
          message: 'Format gambar bukti transfer tidak valid.'
        });
      }

      const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return res.status(400).json({
          success: false,
          message: 'Data gambar base64 tidak valid.'
        });
      }

      const mimeType = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 4.5 * 1024 * 1024) {
        return res.status(413).json({
          success: false,
          message: 'Ukuran gambar terlalu besar (maks. 4MB).'
        });
      }

      const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
      const form = new FormData();
      form.append('chat_id', defaultGroupId);
      form.append('photo', new Blob([buffer], { type: mimeType }), `bukti_${safeCbRef}.${ext}`);
      form.append('caption', caption);
      form.append('parse_mode', 'HTML');
      form.append('reply_markup', JSON.stringify(replyMarkupObj));

      const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form
      });
      const tgData = await tgRes.json();

      if (!tgRes.ok || !tgData?.ok) {
        return res.status(502).json({
          success: false,
          message: tgData?.description || 'Gagal mengirim bukti transfer ke Telegram admin.'
        });
      }

      return res.status(200).json({
        success: true,
        message: 'Bukti transfer berhasil dikirim ke admin untuk diverifikasi.'
      });
    }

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
    } else if (type === 'PAYMENT_CONFIRMATION') {
      const cleanAmt = Number(amount) || 0;
      const safeRef = String(referenceId || bookingId || 'N/A').trim();
      const safeCbRef = safeRef.slice(0, 50);
      const modeLabel = bookingMode === 'home_service' ? 'Home Service' : bookingMode === 'studio' ? 'Datang ke Studio' : '';
      const scheduleLine = scheduleText || [date, time ? `${time} WIB` : ''].filter(Boolean).join(' • ');
      const detailLines = [
        `• <b>Tipe:</b> ${escapeHtml(proofCategory || 'BOOKING')}${modeLabel ? ` (${modeLabel})` : ''}`,
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || 'Pelanggan')}${customerPhone ? ` (${escapeHtml(customerPhone)})` : ''}`,
        barberName ? `• <b>Barber:</b> ${escapeHtml(barberName)}` : '',
        serviceName ? `• <b>Layanan:</b> ${escapeHtml(serviceName)}` : '',
        scheduleLine ? `• <b>Jadwal:</b> ${escapeHtml(scheduleLine)}` : '',
        Number(baseAmount || 0) > 0 && Number(uniqueCode || 0) > 0
          ? `• <b>Rincian:</b> Rp ${Number(baseAmount).toLocaleString('id-ID')} + kode unik <b>${escapeHtml(uniqueCode)}</b>`
          : '',
        `• <b>Cek Mutasi Sebesar:</b> <b>Rp ${cleanAmt.toLocaleString('id-ID')}</b>`,
        `• <b>Ref / ID:</b> <code>${escapeHtml(safeRef)}</code>`,
        `• <b>Waktu Konfirmasi:</b> ${nowStr} WIB`
      ].filter(Boolean).join('\n');

      textToSend =
        `⏳ <b>[KONFIRMASI: PELANGGAN SUDAH TRANSFER]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `${detailLines}\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Pelanggan menekan "Saya Sudah Transfer" tanpa lampiran foto.\nCek mutasi masuk, lalu pilih tindakan:</i>`;

      if (safeRef !== 'N/A') {
        replyMarkup = {
          inline_keyboard: [
            [
              { text: '✅ Verif Lunas', callback_data: `cb_verif:${safeCbRef}` },
              { text: '❌ Tolak / Belum Masuk', callback_data: `cb_reject:${safeCbRef}` }
            ],
            [
              { text: '🔍 Cek Detail', callback_data: `cb_order:${safeCbRef}` }
            ]
          ]
        };
      }
    } else if (type === 'QRIS_CREATED') {
      const cleanAmt = Number(amount) || 0;
      textToSend =
        `🧾 <b>[TAGIHAN QRIS DIBUAT]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Tipe:</b> ${escapeHtml(proofCategory || 'BOOKING')}${bookingMode ? ` (${escapeHtml(bookingMode)})` : ''}\n` +
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || 'Pelanggan')}\n` +
        (barberName ? `• <b>Barber:</b> ${escapeHtml(barberName)}\n` : '') +
        (serviceName ? `• <b>Layanan:</b> ${escapeHtml(serviceName)}\n` : '') +
        `• <b>Total Tagihan:</b> <b>Rp ${cleanAmt.toLocaleString('id-ID')}</b>\n` +
        `• <b>Ref QRIS:</b> <code>${escapeHtml(referenceId || 'N/A')}</code>\n` +
        `• <b>Waktu:</b> ${nowStr} WIB\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Menunggu pembayaran pelanggan (berlaku 15 menit).</i>`;
    } else if (type === 'QRIS_CANCELLED') {
      const cleanAmt = Number(amount) || 0;
      textToSend =
        `🚫 <b>[QRIS DIBATALKAN / KABUR]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || 'Pelanggan')}\n` +
        (barberName ? `• <b>Barber:</b> ${escapeHtml(barberName)}\n` : '') +
        (cleanAmt > 0 ? `• <b>Nominal:</b> Rp ${cleanAmt.toLocaleString('id-ID')}\n` : '') +
        `• <b>Ref / ID:</b> <code>${escapeHtml(referenceId || bookingId || 'N/A')}</code>\n` +
        `• <b>Keterangan:</b> ${escapeHtml(reason || 'Pelanggan membatalkan sebelum bayar')}\n` +
        `• <b>Waktu:</b> ${nowStr} WIB\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Slot jadwal otomatis dilepas kembali.</i>`;
    } else if (type === 'WITHDRAWAL_STATUS') {
      const cleanAmt = Number(amount) || 0;
      const isSuccess = String(status || '').toLowerCase() === 'lunas';
      textToSend =
        `${isSuccess ? '✅' : '❌'} <b>[AUDIT WITHDRAW: ${isSuccess ? 'LUNAS DITRANSFER' : 'DITOLAK'}]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Barber:</b> ${escapeHtml(barberName || '-')}\n` +
        `• <b>Nominal:</b> <b>Rp ${cleanAmt.toLocaleString('id-ID')}</b>\n` +
        `• <b>Rekening:</b> ${escapeHtml(bankName || '')} ${escapeHtml(accountNumber || '')}\n` +
        (!isSuccess && reason ? `• <b>Alasan Tolak:</b> ${escapeHtml(reason)}\n` : '') +
        `• <b>Waktu:</b> ${nowStr} WIB\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Tercatat di log audit keuangan Portal Admin.</i>`;
    } else if (type === 'BOOKING_REFUND_ALERT') {
      const cleanAmt = Number(amount) || 0;
      textToSend =
        `🚨 <b>[ALERT REFUND: BOOKING PAID DIBATALKAN]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Pelanggan:</b> ${escapeHtml(customerName || '-')}\n` +
        `• <b>Barber:</b> ${escapeHtml(barberName || '-')}\n` +
        `• <b>Layanan:</b> ${escapeHtml(serviceName || '-')}\n` +
        `• <b>Jadwal:</b> ${escapeHtml(date || '-')} • ${escapeHtml(time || '-')} WIB\n` +
        `• <b>Nominal Lunas:</b> <b>Rp ${cleanAmt.toLocaleString('id-ID')}</b>\n` +
        `• <b>ID Booking:</b> <code>${escapeHtml(bookingId || 'N/A')}</code>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `<i>Booking ini sudah berstatus PAID lalu dibatalkan. Harap koordinasi refund dana!</i>`;
    } else if (type === 'MAINTENANCE_TOGGLE') {
      textToSend =
        `🛠️ <b>[STATUS SISTEM: ${isMaintenanceActive ? 'MAINTENANCE AKTIF' : 'OPERASIONAL NORMAL'}]</b>\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `• <b>Status Booking Publik:</b> ${isMaintenanceActive ? '🔒 Terkunci Sementara' : '🟢 Dibuka Normal'}\n` +
        (isMaintenanceActive && maintenanceMessage ? `• <b>Pesan:</b> ${escapeHtml(maintenanceMessage)}\n` : '') +
        `• <b>Waktu:</b> ${nowStr} WIB\n` +
        `━━━━━━━━━━━━━━━━━━━`;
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

