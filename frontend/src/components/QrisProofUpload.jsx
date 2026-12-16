import React, { useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, RefreshCw, AlertCircle } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { compressImage } from '../lib/imageUploader';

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
      // 1. Kompres gambar sekecil mungkin (maks 720px, JPEG quality 0.55 -> ~30-70 KB) namun tetap terbaca jelas
      const compressed = await compressImage(file, {
        maxDimension: 720,
        quality: 0.55,
        cropSquare: false,
        format: 'image/jpeg'
      });

      // 2. Coba upload ke Supabase Storage terlebih dahulu (bucket 'avatars' folder 'proofs/')
      let proofUrl = null;
      if (isSupabaseConfigured && supabase && compressed?.blob) {
        try {
          const cleanRef = String(referenceId || bookingId || 'proof').replace(/[^a-zA-Z0-9_-]/g, '');
          const filePath = `proofs/proof-${cleanRef}-${Date.now()}.jpg`;
          const { data: upData, error: upErr } = await supabase.storage
            .from('avatars')
            .upload(filePath, compressed.blob, {
              contentType: 'image/jpeg',
              upsert: true
            });

          if (!upErr && upData) {
            const { data: pubData } = supabase.storage.from('avatars').getPublicUrl(filePath);
            if (pubData?.publicUrl) {
              proofUrl = pubData.publicUrl;
            }
          }
        } catch {
          // Lanjut fallback base64 super-kompres jika Storage RLS menolak anon
        }
      }

      // 3. Kirim notifikasi ke Telegram Admin (via proofUrl jika berhasil masuk Storage, atau dataUrl super-kompres)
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
          proofUrl,
          imageBase64: proofUrl ? undefined : compressed.dataUrl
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
