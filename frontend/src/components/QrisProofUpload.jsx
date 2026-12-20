import React, { useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, RefreshCw, AlertCircle } from 'lucide-react';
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
  onCheckStatus,
  onProofSent,
  defaultExpanded = false,
  compact = false,
  isDark = false
}) {
  const [showUploadBox, setShowUploadBox] = useState(defaultExpanded);
  const [checking, setChecking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleCheck = async () => {
    if (typeof onCheckStatus !== 'function') {
      setNotice('Pembayaran belum terdeteksi otomatis. Silakan kirim bukti transfer agar segera dicek admin.');
      setShowUploadBox(true);
      return;
    }

    setChecking(true);
    setErrorMsg('');
    setNotice('');
    try {
      const isPaidNow = await onCheckStatus();
      if (!isPaidNow) {
        setNotice('Pembayaran masih menunggu verifikasi. Kirim screenshot bukti transfer di bawah untuk mempercepat pengecekan.');
        setShowUploadBox(true);
      }
    } catch {
      setNotice('Status belum terkonfirmasi otomatis. Silakan kirim screenshot bukti transfer untuk dicek admin.');
      setShowUploadBox(true);
    } finally {
      setChecking(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setErrorMsg('');
    setNotice('');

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
      setNotice('');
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
      {notice && (
        <div className={`px-3 py-2 rounded-xl text-[11px] font-medium text-left flex items-start gap-2 border ${
          isDark
            ? 'bg-neutral-900 border-neutral-700 text-neutral-100'
            : 'bg-[#171717] border-neutral-800 text-white'
        }`}>
          <AlertCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {!compact && (
        <div className="flex items-center justify-center gap-2 text-[11px] flex-wrap">
          <button
            type="button"
            onClick={handleCheck}
            disabled={checking}
            className={`underline font-semibold cursor-pointer disabled:opacity-50 ${
              isDark ? 'text-neutral-200 hover:text-white' : 'text-neutral-700 hover:text-black'
            }`}
          >
            {checking ? 'Mengecek...' : 'Cek Status Pembayaran'}
          </button>
          <span className="text-neutral-400">•</span>
          <button
            type="button"
            onClick={() => setShowUploadBox((prev) => !prev)}
            className="font-semibold text-[#285844] hover:text-[#1E4334] cursor-pointer"
          >
            {showUploadBox ? 'Sembunyikan Upload Bukti' : 'Upload Bukti Transfer'}
          </button>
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
                Lampirkan screenshot bukti transfer (langsung diteruskan ke admin, tidak disimpan di server):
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
