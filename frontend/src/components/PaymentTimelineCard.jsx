import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Headphones,
  Info,
  Plane,
  Store,
  ChevronRight,
  QrCode,
  ArrowRight
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { RazorEMark } from './Logo';
import QrisProofUpload from './QrisProofUpload';

function formatCountdown(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatTimeWib(dateInput) {
  try {
    return new Date(dateInput).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    }).replace(/\./g, ':');
  } catch {
    return '--:--:--';
  }
}

function formatDateLongId(dateInput) {
  try {
    return new Date(dateInput).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return '-';
  }
}

function formatDateShortId(dateInput) {
  try {
    return new Date(dateInput).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return '-';
  }
}

function getSupportWhatsappUrl() {
  try {
    const raw = localStorage.getItem('ecukur_platform_settings');
    const parsed = raw ? JSON.parse(raw) : null;
    const phone = String(parsed?.supportWhatsapp || '6281234567890').replace(/[^0-9]/g, '');
    return `https://wa.me/${phone}?text=${encodeURIComponent('Halo CS E-CUKUR, saya butuh bantuan terkait verifikasi pembayaran QRIS saya.')}`;
  } catch {
    return `https://wa.me/6281234567890?text=${encodeURIComponent('Halo CS E-CUKUR, saya butuh bantuan terkait verifikasi pembayaran QRIS saya.')}`;
  }
}

export default function PaymentTimelineCard({
  isPaid = false,
  type = 'BOOKING', // 'BOOKING' | 'WALK_IN_QRIS' | 'TIP'
  referenceId = '',
  bookingId = null,
  customerName = 'Pelanggan',
  barberName = 'Barber E-CUKUR',
  serviceName = 'Layanan Cukur',
  scheduleText = '',
  totalAmount = 0,
  uniqueCode = null,
  qrisImageUrl = '',
  expiresAt = null,
  onCheckStatus,
  onCancel,
  cancelLabel = 'Batalkan / Ubah Jadwal',
  onDone,
  doneLabel = 'Kembali',
  primaryActionNode = null,
  isDark = false
}) {
  const [createdAtIso] = useState(() => new Date().toISOString());
  const [confirmedAtIso, setConfirmedAtIso] = useState(null);
  const [proofSentAtIso, setProofSentAtIso] = useState(null);
  const [lastUpdatedIso, setLastUpdatedIso] = useState(() => new Date().toISOString());
  const paidAtIso = isPaid ? lastUpdatedIso : null;
  const [remainingMs, setRemainingMs] = useState(() => {
    if (!expiresAt) return 15 * 60 * 1000;
    return Math.max(0, new Date(expiresAt).getTime() - Date.now());
  });
  const [copiedId, setCopiedId] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);
  const [showQr, setShowQr] = useState(true);
  const receiptRef = useRef(null);

  const hasSubmitted = Boolean(confirmedAtIso || proofSentAtIso);

  useEffect(() => {
    if (isPaid) return undefined;
    const expiryTime = expiresAt ? new Date(expiresAt).getTime() : (new Date(createdAtIso).getTime() + 15 * 60 * 1000);
    const tick = () => {
      setRemainingMs(Math.max(0, expiryTime - Date.now()));
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [expiresAt, createdAtIso, isPaid]);

  const handleCopy = async (text, setter) => {
    try {
      await navigator.clipboard.writeText(String(text || ''));
      setter(true);
      setTimeout(() => setter(false), 1800);
    } catch {}
  };

  const handleAlreadyTransferred = async () => {
    if (confirmedAtIso || isConfirming) {
      setShowQr(false);
      return;
    }
    setIsConfirming(true);
    const nowIso = new Date().toISOString();
    try {
      await fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'PAYMENT_CONFIRMATION',
          proofCategory: type,
          referenceId,
          bookingId,
          customerName,
          barberName,
          serviceName,
          scheduleText,
          uniqueCode,
          amount: totalAmount
        })
      }).catch(() => {});
    } finally {
      setConfirmedAtIso(nowIso);
      setLastUpdatedIso(nowIso);
      setShowQr(false);
      setIsConfirming(false);
    }
  };

  const handleProofSent = () => {
    const nowIso = new Date().toISOString();
    setProofSentAtIso(nowIso);
    if (!confirmedAtIso) setConfirmedAtIso(nowIso);
    setLastUpdatedIso(nowIso);
    setShowQr(false);
  };

  const handleDownloadReceipt = async () => {
    if (!receiptRef.current) return;
    try {
      setIsDownloadingReceipt(true);
      const dataUrl = await toPng(receiptRef.current, {
        quality: 0.98,
        pixelRatio: 2.5,
        cacheBust: true,
        backgroundColor: '#FFFFFF'
      });
      const link = document.createElement('a');
      link.download = `Bukti_Bayar_ECUKUR_${referenceId || bookingId || 'QRIS'}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Gagal mengunduh bukti pembayaran:', err);
    } finally {
      setIsDownloadingReceipt(false);
    }
  };

  const shortRef = useMemo(() => {
    const raw = String(referenceId || bookingId || 'TRX');
    return raw.length > 20 ? `${raw.slice(0, 12)}…${raw.slice(-5)}` : raw;
  }, [referenceId, bookingId]);

  const progressPercent = isPaid ? 100 : hasSubmitted ? 62 : 24;
  const supportUrl = useMemo(() => getSupportWhatsappUrl(), []);

  // ──────────────────────────────────────────────────
  // A. LAYAR BERHASIL (STRUK KONFIRMASI RESMI E-CUKUR)
  // ──────────────────────────────────────────────────
  if (isPaid) {
    return (
      <div className="space-y-3 text-left">
        <div
          ref={receiptRef}
          className="rounded-3xl overflow-hidden border border-neutral-200 bg-white shadow-sm"
        >
          {/* Dark Hero Header */}
          <div className="relative bg-[#171717] px-5 pt-6 pb-7 text-center text-white overflow-hidden">
            <div className="flex items-center justify-center gap-1.5 mb-4 opacity-90">
              <div className="w-5 h-5 rounded-full bg-white text-[#171717] flex items-center justify-center p-1">
                <RazorEMark className="w-full h-full" color="#171717" />
              </div>
              <span className="font-sora font-extrabold text-sm tracking-tight lowercase">e cukur</span>
            </div>

            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 320, damping: 20 }}
              className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/30"
            >
              <Check className="w-9 h-9 stroke-[3]" />
            </motion.div>

            <h4 className="font-display font-extrabold text-xl mt-3 tracking-tight">
              Pembayaran Berhasil!
            </h4>
            <p className="text-xs text-neutral-300 mt-1 max-w-[260px] mx-auto leading-relaxed">
              Terima kasih, transaksi Anda sudah terverifikasi dan diproses oleh sistem.
            </p>
          </div>

          {/* Receipt Body */}
          <div className="p-5 space-y-4 bg-white">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium text-neutral-500 block">Total Pembayaran</span>
                <span className="font-display font-extrabold text-2xl text-[#171717] tracking-tight font-mono">
                  Rp {Number(totalAmount || 0).toLocaleString('id-ID')}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Berhasil</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-neutral-100 text-xs">
              <div className="min-w-0">
                <span className="text-[10.5px] text-neutral-400 block mb-0.5">ID Transaksi</span>
                <span className="font-mono font-bold text-[#171717] text-[11px] bg-neutral-100 px-2 py-1 rounded-lg inline-block max-w-full truncate">
                  {shortRef}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10.5px] text-neutral-400 block mb-0.5">Tanggal</span>
                <span className="font-mono font-bold text-[#171717] text-[11px]">
                  {formatDateShortId(paidAtIso || createdAtIso)} • {formatTimeWib(paidAtIso || createdAtIso).slice(0, 5)}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-neutral-100 space-y-2">
              <span className="text-xs font-bold text-[#171717] block">Ringkasan Transaksi</span>
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#F7F6F2] border border-neutral-200/80">
                <div className="w-10 h-10 rounded-xl bg-[#285844] text-white flex items-center justify-center shrink-0">
                  <Store className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <strong className="text-xs font-bold text-[#171717] block truncate">
                    {barberName}
                  </strong>
                  <span className="text-[11px] text-neutral-600 block truncate">
                    {serviceName}{scheduleText ? ` • ${scheduleText}` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-neutral-100 text-xs">
              <span className="text-neutral-500">Metode Pembayaran</span>
              <span className="inline-flex items-center gap-1 font-mono font-bold text-[#171717]">
                <QrCode className="w-3.5 h-3.5 text-[#285844]" />
                <span>QRIS</span>
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons (di luar area download struk) */}
        <div className="space-y-2 pt-1">
          {primaryActionNode}

          <button
            type="button"
            disabled={isDownloadingReceipt}
            onClick={handleDownloadReceipt}
            className="w-full py-3 bg-[#171717] hover:bg-neutral-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{isDownloadingReceipt ? 'Menyiapkan Bukti...' : 'Download Bukti'}</span>
          </button>

          {typeof onDone === 'function' && (
            <button
              type="button"
              onClick={onDone}
              className="w-full py-2.5 bg-white hover:bg-neutral-50 border border-neutral-300 text-[#171717] font-semibold text-xs rounded-xl transition-colors cursor-pointer"
            >
              {doneLabel}
            </button>
          )}
        </div>
      </div>
    );
  }

  // ──────────────────────────────────────────────────
  // B. LAYAR PEMBAYARAN & TIMELINE KONFIRMASI (ALA FLIP)
  // ──────────────────────────────────────────────────
  const steps = [
    {
      key: 'created',
      title: 'Transaksi dibuat',
      time: `${formatDateLongId(createdAtIso)} • ${formatTimeWib(createdAtIso)}`,
      desc: 'Detail pembayaran berhasil dibuat.',
      state: 'done'
    },
    {
      key: 'waiting',
      title: 'Menunggu pembayaran',
      time: `${formatDateLongId(createdAtIso)} • ${formatTimeWib(createdAtIso)}`,
      desc: hasSubmitted ? 'Instruksi QRIS telah ditampilkan.' : 'Silakan scan QRIS dan transfer sesuai nominal.',
      state: hasSubmitted ? 'done' : 'active'
    },
    {
      key: 'received',
      title: 'Pembayaran diterima',
      time: confirmedAtIso ? `${formatDateLongId(confirmedAtIso)} • ${formatTimeWib(confirmedAtIso)}` : null,
      desc: proofSentAtIso
        ? 'Konfirmasi & bukti transfer telah diteruskan ke admin.'
        : confirmedAtIso
          ? 'Menunggu konfirmasi dari sistem / admin...'
          : 'Klik "Saya Sudah Transfer" setelah menyelesaikan pembayaran.',
      state: proofSentAtIso ? 'done' : confirmedAtIso ? 'active' : 'pending'
    },
    {
      key: 'verified',
      title: 'Pembayaran diverifikasi',
      time: null,
      desc: hasSubmitted
        ? 'Nominal dan referensi transaksi sedang dicocokkan.'
        : 'Belum selesai.',
      state: hasSubmitted ? 'active' : 'pending'
    },
    {
      key: 'completed',
      title: 'Transaksi selesai',
      time: null,
      desc: 'Bukti pembayaran & tiket akan tersedia di sini.',
      state: 'pending'
    }
  ];

  return (
    <div className="space-y-3 text-left">
      <div className="rounded-3xl overflow-hidden border border-neutral-200 bg-white shadow-sm">
        {/* Top Dark Status Banner */}
        <div className="relative bg-[#171717] px-4 pt-4 pb-5 text-white overflow-hidden">
          {/* Subtle Barber Pole Accent Strip on far right */}
          <div
            aria-hidden="true"
            className="absolute right-0 top-0 bottom-0 w-3 opacity-80"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, #b91c1c 0px, #b91c1c 8px, #ffffff 8px, #ffffff 16px, #1e3a8a 16px, #1e3a8a 24px, #ffffff 24px, #ffffff 32px)'
            }}
          />

          <div className="flex items-center justify-between pr-3 mb-3">
            <div className="flex items-center gap-1.5">
              <div className="w-5 h-5 rounded-full bg-white text-[#171717] flex items-center justify-center p-1">
                <RazorEMark className="w-full h-full" color="#171717" />
              </div>
              <span className="font-sora font-extrabold text-sm tracking-tight lowercase">e cukur</span>
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-neutral-200">
              {hasSubmitted ? 'Verifikasi' : 'QRIS'}
            </span>
          </div>

          <div className="flex items-center gap-3 pr-4">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h4 className="font-display font-bold text-sm leading-tight">
                {hasSubmitted ? 'Pembayaran Anda sedang diproses' : 'Menunggu pembayaran QRIS'}
              </h4>
              <p className="text-[11px] text-neutral-300 mt-0.5">
                {hasSubmitted ? 'Mohon tunggu konfirmasi dari sistem atau admin…' : 'Scan QRIS lalu konfirmasi setelah transfer.'}
              </p>
            </div>
          </div>

          {/* ── Flight Takeoff → Green Check Progress Track ── */}
          <div className="mt-4 pr-3">
            <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400 mb-1.5">
              <span>Tagihan Dibuat</span>
              <span>{hasSubmitted ? 'Diverifikasi' : 'Bayar'}</span>
              <span>Selesai</span>
            </div>
            <div className="relative h-2 rounded-full bg-white/15 overflow-visible flex items-center">
              <motion.div
                initial={{ width: '8%' }}
                animate={{ width: `${progressPercent}%` }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300"
              />
              {/* Animated Plane gliding along the track */}
              <motion.div
                initial={{ left: '4%' }}
                animate={{
                  left: `calc(${progressPercent}% - 12px)`,
                  y: [0, -2, 0]
                }}
                transition={{
                  left: { duration: 0.9, ease: [0.22, 1, 0.36, 1] },
                  y: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                }}
                className="absolute w-6 h-6 rounded-full bg-white text-[#285844] flex items-center justify-center shadow-md"
              >
                <Plane className="w-3.5 h-3.5 rotate-45" />
              </motion.div>
              {/* Destination Check Node */}
              <div className="absolute -right-0.5 w-4 h-4 rounded-full bg-white/20 border border-white/40 flex items-center justify-center">
                <Check className="w-2.5 h-2.5 text-white/60" />
              </div>
            </div>
          </div>
        </div>

        {/* White Card Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Amount & Countdown Row */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-medium text-neutral-500 block">Total Pembayaran</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="font-display font-extrabold text-2xl text-[#171717] tracking-tight font-mono">
                  Rp {Number(totalAmount || 0).toLocaleString('id-ID')}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(totalAmount, setCopiedAmount)}
                  className="p-1 rounded-md bg-neutral-100 hover:bg-neutral-200 text-neutral-600 cursor-pointer"
                  title="Salin nominal"
                >
                  {copiedAmount ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              {uniqueCode ? (
                <span className="text-[10px] text-neutral-400">Termasuk kode unik {uniqueCode}</span>
              ) : null}
            </div>

            <div className="text-right shrink-0">
              <span className="inline-flex items-center gap-1 text-[10px] text-neutral-500">
                <Clock className="w-3 h-3" />
                <span>Batas Waktu</span>
              </span>
              <span className={`font-mono font-extrabold text-base block ${
                remainingMs < 3 * 60 * 1000 ? 'text-rose-600' : 'text-[#171717]'
              }`}>
                {formatCountdown(remainingMs)}
              </span>
            </div>
          </div>

          {/* Transaction ID & Copy */}
          <div className="flex items-center justify-between gap-2 py-2.5 border-y border-neutral-100 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-neutral-500 shrink-0 text-[11px]">ID Transaksi</span>
              <span className="font-mono font-bold text-[#171717] text-[11px] bg-neutral-100 px-2 py-0.5 rounded-md truncate">
                {shortRef}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(referenceId || bookingId, setCopiedId)}
              className="px-2.5 py-1 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copiedId ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              <span>{copiedId ? 'Disalin' : 'Salin'}</span>
            </button>
          </div>

          {/* QRIS Area (collapsible after user confirms transfer) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-neutral-700">Kode QRIS Dinamis</span>
              {hasSubmitted && (
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  className="text-[11px] font-semibold text-[#285844] hover:underline cursor-pointer"
                >
                  {showQr ? 'Sembunyikan QRIS' : 'Tampilkan QRIS'}
                </button>
              )}
            </div>

            <AnimatePresence initial={false}>
              {showQr && qrisImageUrl && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="p-3 bg-[#F7F6F2] rounded-2xl border border-neutral-200 text-center space-y-2">
                    <div className="w-40 h-40 mx-auto bg-white p-2 rounded-xl border border-neutral-200 flex items-center justify-center">
                      <img
                        src={qrisImageUrl}
                        alt="QRIS Dinamis E-CUKUR"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <p className="text-[10.5px] text-neutral-600 leading-snug">
                      Scan dengan <strong>BCA, Mandiri, BRI, GoPay, OVO, DANA, atau ShopeePay</strong>. Nominal terisi otomatis.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Primary Semi-Automatic Confirmation Button (does NOT mark PAID!) */}
            {!hasSubmitted && (
              <button
                type="button"
                disabled={isConfirming}
                onClick={handleAlreadyTransferred}
                className="w-full py-3 bg-[#285844] hover:bg-[#1E4334] disabled:opacity-60 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
              >
                <span>{isConfirming ? 'Mengirim Konfirmasi...' : 'Saya Sudah Transfer'}</span>
                {!isConfirming && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          {/* ── Vertical 5-Step Animated Timeline ── */}
          <div className="pt-1 space-y-0">
            {steps.map((step, idx) => {
              const isLast = idx === steps.length - 1;
              const isDone = step.state === 'done';
              const isActive = step.state === 'active';
              return (
                <div key={step.key} className="relative flex gap-3 pb-3 last:pb-0">
                  {!isLast && (
                    <div
                      aria-hidden="true"
                      className={`absolute left-[10px] top-5 bottom-0 w-[2px] ${
                        isDone ? 'bg-[#171717]' : 'bg-neutral-200'
                      }`}
                    />
                  )}
                  <div className="relative z-10 mt-0.5 shrink-0">
                    {isDone ? (
                      <motion.div
                        initial={{ scale: 0.6 }}
                        animate={{ scale: 1 }}
                        className="w-[22px] h-[22px] rounded-full bg-[#171717] text-white flex items-center justify-center"
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </motion.div>
                    ) : isActive ? (
                      <div className="w-[22px] h-[22px] rounded-full bg-[#285844]/15 border-2 border-[#285844] flex items-center justify-center">
                        <span className="w-2 h-2 rounded-full bg-[#285844] animate-pulse" />
                      </div>
                    ) : (
                      <div className="w-[22px] h-[22px] rounded-full bg-white border-2 border-neutral-200" />
                    )}
                  </div>
                  <div
                    className={`flex-1 min-w-0 rounded-xl px-2.5 py-1.5 -mt-1 transition-colors ${
                      isActive ? 'bg-[#285844]/8 border border-[#285844]/20' : ''
                    }`}
                  >
                    <p className={`text-xs font-bold leading-snug ${
                      isDone || isActive ? 'text-[#171717]' : 'text-neutral-400'
                    }`}>
                      {step.title}
                    </p>
                    {step.time && (
                      <p className="text-[10px] font-mono text-neutral-500 mt-0.5">{step.time}</p>
                    )}
                    <p className={`text-[10.5px] mt-0.5 leading-snug ${
                      isActive ? 'text-[#285844] font-medium' : 'text-neutral-500'
                    }`}>
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Upload Bukti Langsung ke Telegram (Tanpa Supabase Storage) */}
          <QrisProofUpload
            referenceId={referenceId}
            bookingId={bookingId}
            type={type}
            customerName={customerName}
            barberName={barberName}
            serviceName={serviceName}
            scheduleText={scheduleText}
            uniqueCode={uniqueCode}
            amount={totalAmount}
            qrisImageUrl={qrisImageUrl}
            onCheckStatus={onCheckStatus}
            onProofSent={handleProofSent}
            defaultExpanded={hasSubmitted}
            isDark={isDark}
          />

          {/* Last Updated Bar */}
          <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-neutral-100 text-[10.5px] text-neutral-600">
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-neutral-500" />
              <span>Pembaruan terakhir</span>
            </span>
            <span className="font-mono font-bold text-[#171717]">{formatTimeWib(lastUpdatedIso)}</span>
          </div>

          {/* Customer Service Card */}
          <a
            href={supportUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border border-neutral-200 hover:border-neutral-300 bg-white hover:bg-neutral-50 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-neutral-100 text-[#171717] flex items-center justify-center shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[#171717] block">Butuh bantuan?</span>
                <span className="text-[10.5px] text-neutral-500 block truncate">Hubungi Customer Service kami</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
          </a>
        </div>
      </div>

      {typeof onCancel === 'function' && (
        <button
          type="button"
          onClick={onCancel}
          className="w-full py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-600 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
        >
          {cancelLabel}
        </button>
      )}
    </div>
  );
}
