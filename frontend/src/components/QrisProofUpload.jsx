import React, { useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, RefreshCw, QrCode, Copy, Check, Download } from 'lucide-react';
import { compressImage } from '../lib/imageUploader';

export default function QrisProofUpload({
  referenceId,
  bookingId,
  type = 'BOOKING',
  customerName = 'Pelanggan',
  customerPhone = '',
  barberName = '',
  serviceName = '',
  scheduleText = '',
  bookingMode = '',
  baseAmount = 0,
  uniqueCode = null,
  amount = 0,
  qrisImageUrl = '',
  onProofSent,
  defaultExpanded = false,
  compact = false,
  isDark = false
}) {
  const [showUploadBox, setShowUploadBox] = useState(defaultExpanded);
  const [showQrisBox, setShowQrisBox] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleCopyAmount = async () => {
    try {
      await navigator.clipboard.writeText(String(amount || 0));
      setCopiedAmount(true);
      setTimeout(() => setCopiedAmount(false), 1800);
    } catch {}
  };

  const handleDownloadQris = () => {
    if (!qrisImageUrl) return;
    const link = document.createElement('a');
    link.href = qrisImageUrl;
    link.download = `QRIS-ECUKUR-${referenceId || 'BAYAR'}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setErrorMsg('');

    try {
      // Kompres langsung di browser agar ringan & cepat terkirim langsung ke Telegram (tanpa disimpan di Supabase Storage)
      const compressed = await compressImage(file, {
        maxDimension: 720,
        quality: 0.6,
        cropSquare: false,
        format: 'image/jpeg'
      });

      const res = await fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'SUBMIT_PROOF',
          proofCategory: type,
          referenceId,
          bookingId,
          customerName,
          customerPhone,
          barberName,
          serviceName,
          scheduleText,
          bookingMode,
          baseAmount,
          uniqueCode,
          amount,
          imageBase64: compressed.dataUrl
        })
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || json?.error || 'Gagal mengirim bukti transfer.');
      }

      setSent(true);
      if (typeof onProofSent === 'function') {
        onProofSent();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal mengirim bukti transfer. Coba lagi.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2.5 pt-1 text-center">
      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setShowQrisBox((prev) => {
                const next = !prev;
                if (next) setShowUploadBox(false);
                return next;
              });
            }}
            className={`w-full py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              showQrisBox
                ? isDark
                  ? 'border-[#285844] bg-[#285844]/25 text-white'
                  : 'border-[#285844] bg-[#285844]/10 text-[#285844]'
                : isDark
                  ? 'border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200'
                  : 'border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 shrink-0" />
            <span>{showQrisBox ? 'Tutup QRIS' : 'Belum Bayar / Scan QRIS?'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowUploadBox((prev) => {
                const next = !prev;
                if (next) setShowQrisBox(false);
                return next;
              });
            }}
            className={`w-full py-2.5 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
              showUploadBox
                ? isDark
                  ? 'border-white/30 bg-white/15 text-white'
                  : 'border-neutral-400 bg-neutral-100 text-[#171717]'
                : isDark
                  ? 'border-white/15 bg-white/5 hover:bg-white/10 text-neutral-200'
                  : 'border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700'
            }`}
          >
            {showUploadBox ? 'Tutup Bantuan' : 'Ada kendala saat bayar?'}
          </button>
        </div>
      )}

      {!compact && showQrisBox && (
        <div className={`p-3.5 rounded-2xl border text-center space-y-3 ${
          isDark
            ? 'bg-white/5 border-white/15 text-neutral-200'
            : 'bg-[#F7F6F2] border-neutral-200 text-neutral-700'
        }`}>
          {qrisImageUrl ? (
            <div className="space-y-2.5">
              <div className="w-44 h-44 mx-auto bg-white p-2.5 rounded-2xl border border-neutral-200 flex items-center justify-center shadow-xs">
                <img
                  src={qrisImageUrl}
                  alt="QRIS Dinamis E-CUKUR"
                  className="w-full h-full object-contain"
                />
              </div>

              <button
                type="button"
                onClick={handleDownloadQris}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  isDark
                    ? 'border-white/20 bg-white/10 hover:bg-white/15 text-white'
                    : 'border-neutral-200 bg-white hover:bg-neutral-50 text-[#171717]'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh QRIS</span>
              </button>
            </div>
          ) : (
            <p className={`text-[11px] leading-snug ${isDark ? 'text-neutral-300' : 'text-neutral-600'}`}>
              Gambar QRIS tidak tersedia di panel ini. Silakan scan QRIS utama di layar pembayaran atau transfer sesuai nominal di bawah.
            </p>
          )}

          {Number(amount || 0) > 0 && (
            <div className={`px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-left ${
              isDark ? 'bg-black/20 border-white/10' : 'bg-white border-neutral-200'
            }`}>
              <div className="min-w-0">
                <span className={`text-[10.5px] block ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                  Nominal Persis
                </span>
                <span className={`font-mono font-extrabold text-sm block ${isDark ? 'text-white' : 'text-[#171717]'}`}>
                  Rp {Number(amount || 0).toLocaleString('id-ID')}
                </span>
                {uniqueCode ? (
                  <span className={`text-[10px] block ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                    Termasuk kode unik {uniqueCode}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={handleCopyAmount}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                  isDark
                    ? 'border-white/15 bg-white/10 hover:bg-white/15 text-white'
                    : 'border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700'
                }`}
              >
                {copiedAmount ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedAmount ? 'Disalin' : 'Salin'}</span>
              </button>
            </div>
          )}

          <ol className={`text-[11px] text-left space-y-1 pl-4 list-decimal leading-snug ${
            isDark ? 'text-neutral-300' : 'text-neutral-600'
          }`}>
            <li>Unduh atau screenshot kode QRIS di atas.</li>
            <li>Buka aplikasi m-banking/e-wallet lalu pilih <strong>Scan QRIS</strong>.</li>
            <li>Pastikan nominal sesuai hingga digit terakhir, lalu selesaikan pembayaran.</li>
          </ol>
        </div>
      )}

      {(showUploadBox || compact) && (
        <div className={`p-3 rounded-2xl border text-center space-y-2 ${
          isDark
            ? 'bg-white/5 border-white/15 text-neutral-200'
            : 'bg-neutral-50 border-neutral-200 text-neutral-700'
        }`}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
          />

          {sent ? (
            <div className="py-1.5 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                <span>Bukti terkirim ke admin</span>
              </div>
              <p className="text-[10.5px] opacity-80">
                Halaman ini akan otomatis lanjut setelah pembayaran dikonfirmasi.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[10.5px] underline font-semibold opacity-75 hover:opacity-100 cursor-pointer pt-0.5"
              >
                Kirim ulang foto lain
              </button>
            </div>
          ) : (
            <>
              <p className="text-[11px] leading-snug text-neutral-600">
                Lampirkan screenshot bukti transfer:
              </p>

              {errorMsg && (
                <p className="text-[10.5px] text-red-600 font-semibold">{errorMsg}</p>
              )}

              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className={`w-full py-2.5 px-3 rounded-xl border border-dashed text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
                  isDark
                    ? 'border-neutral-500 bg-white/10 hover:bg-white/15 text-white'
                    : 'border-[#285844]/40 bg-white hover:bg-[#285844]/5 text-[#285844]'
                }`}
              >
                {uploading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Mengirim Bukti...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>Pilih Screenshot Bukti Transfer</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
