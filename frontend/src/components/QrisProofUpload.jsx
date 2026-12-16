import React, { useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, RefreshCw, AlertCircle } from 'lucide-react';

async function compressProofImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 960;
        let { naturalWidth: w, naturalHeight: h } = img;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Gambar tidak dapat dibaca.'));
    };
    img.src = objectUrl;
  });
}

export default function QrisProofUpload({
  referenceId,
  bookingId,
  type = 'BOOKING',
  customerName = 'Pelanggan',
  amount = 0,
  onCheckStatus,
  isDark = false
}) {
  const [showUploadBox, setShowUploadBox] = useState(false);
  const [checking, setChecking] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleCheck = async () => {
    if (typeof onCheckStatus !== 'function') {
      setNotice('Pembayaran belum terdeteksi otomatis. Anda dapat mengirim bukti transfer di bawah agar diverifikasi admin.');
      setShowUploadBox(true);
      return;
    }

    setChecking(true);
    setErrorMsg('');
    setNotice('');
    try {
      const isPaidNow = await onCheckStatus();
      if (!isPaidNow) {
        setNotice('Pembayaran belum terdeteksi otomatis. Anda dapat mengirim bukti transfer di bawah agar diverifikasi admin.');
        setShowUploadBox(true);
      }
    } catch {
      setNotice('Pembayaran belum terdeteksi otomatis. Silakan kirim bukti transfer di bawah untuk dicek admin.');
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
      const imageBase64 = await compressProofImage(file);
      const res = await fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'SUBMIT_PROOF',
          proofCategory: type,
          referenceId,
          bookingId,
          customerName,
          amount,
          imageBase64
        })
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        throw new Error(json?.message || json?.error || 'Gagal mengirim bukti transfer.');
      }

      setSent(true);
      setNotice('');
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
            ? 'bg-amber-950/60 border-amber-500/30 text-amber-200'
            : 'bg-[#17212B] border-neutral-700 text-white'
        }`}>
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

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
          className="font-semibold text-amber-600 hover:text-amber-700 cursor-pointer"
        >
          {showUploadBox ? 'Sembunyikan Upload Bukti' : 'Kendala? Upload Bukti Bayar'}
        </button>
      </div>

      {showUploadBox && (
        <div className={`p-3 rounded-2xl border text-center space-y-2.5 ${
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
            <div className="py-2 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                <CheckCircle2 className="w-4 h-4" />
                <span>Bukti Transfer Terkirim ke Admin!</span>
              </div>
              <p className="text-[10.5px] opacity-80">
                Mohon tunggu sebentar, admin sedang mengecek bukti Anda. Halaman ini akan otomatis lanjut setelah diverifikasi.
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[10.5px] underline font-semibold opacity-75 hover:opacity-100 cursor-pointer pt-1"
              >
                Kirim ulang foto lain
              </button>
            </div>
          ) : (
            <>
              <p className="text-[11px] leading-snug">
                Sudah transfer tapi belum terdeteksi? Unggah screenshot bukti transfer Anda untuk verifikasi admin:
              </p>

              {errorMsg && (
                <p className="text-[10.5px] text-red-500 font-semibold">{errorMsg}</p>
              )}

              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className={`w-full py-2.5 px-3 rounded-xl border border-dashed text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 ${
                  isDark
                    ? 'border-amber-400/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300'
                    : 'border-amber-400 bg-white hover:bg-amber-50/60 text-amber-700'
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
