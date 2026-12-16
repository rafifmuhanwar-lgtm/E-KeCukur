// Relay screenshot bukti transfer QRIS langsung ke grup Telegram internal admin (tanpa menyimpan ke database/storage)

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '6mb'
    }
  }
};

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const groupId = (process.env.TELEGRAM_GROUP_ID || '-1004385368403').trim();

  if (!token || !groupId) {
    return res.status(500).json({
      success: false,
      message: 'Konfigurasi bot Telegram belum tersedia di server.'
    });
  }

  try {
    const {
      referenceId,
      bookingId,
      type = 'BOOKING',
      customerName = 'Pelanggan',
      amount = 0,
      imageBase64
    } = req.body || {};

    const targetRef = String(referenceId || bookingId || '').trim();
    if (!targetRef) {
      return res.status(400).json({
        success: false,
        message: 'Reference ID atau Booking ID wajib disertakan.'
      });
    }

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
    const nowWib = new Date().toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit'
    });

    const caption =
      `🧾 <b>[BUKTI TRANSFER MANUAL]</b>\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `• <b>Tipe:</b> ${escapeHtml(type)}\n` +
      `• <b>Nama:</b> ${escapeHtml(customerName)}\n` +
      `• <b>Nominal:</b> <b>Rp ${(Number(amount) || 0).toLocaleString('id-ID')}</b>\n` +
      `• <b>Ref / ID:</b> <code>${escapeHtml(targetRef)}</code>\n` +
      `• <b>Waktu Kirim:</b> ${nowWib} WIB\n` +
      `━━━━━━━━━━━━━━━━━━━\n` +
      `<i>Cek mutasi &amp; foto bukti di atas sebelum klik Verif Lunas:</i>`;

    const form = new FormData();
    form.append('chat_id', groupId);
    form.append('photo', new Blob([buffer], { type: mimeType }), `bukti_${targetRef}.${ext}`);
    form.append('caption', caption);
    form.append('parse_mode', 'HTML');
    form.append(
      'reply_markup',
      JSON.stringify({
        inline_keyboard: [
          [
            { text: '✅ Verif Lunas', callback_data: `cb_verif:${targetRef}` },
            { text: '🔍 Cek Detail', callback_data: `cb_order:${targetRef}` }
          ]
        ]
      })
    );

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
  } catch (err) {
    console.error('[Telegram Proof Relay Error]:', err);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengirim bukti transfer.'
    });
  }
}
