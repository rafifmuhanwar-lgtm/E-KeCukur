import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Headphones,
  Info,
  QrCode,
  RefreshCw,
  Store,
  Ticket,
  XCircle
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { RazorEMark } from '../../components/Logo';
import LottieAnimation from '../../components/LottieAnimation';
import QrisProofUpload from '../../components/QrisProofUpload';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { fetchBookingTracking } from '../../lib/bookingTracking';
import { checkQrisPaymentStatus } from '../../lib/qrisPayment';
import { useStore } from '../../store';
import paperPlaneProcessing from '../../assets/lottie/paper-plane-processing.json';
import paperPlaneSuccess from '../../assets/lottie/paper-plane-success.json';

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
    return `https://wa.me/${phone}?text=${encodeURIComponent('Halo CS E-CUKUR, saya butuh bantuan terkait pembayaran QRIS saya.')}`;
  } catch {
    return `https://wa.me/6281234567890?text=${encodeURIComponent('Halo CS E-CUKUR, saya butuh bantuan terkait pembayaran QRIS saya.')}`;
  }
}

export default function PaymentStatus() {
  const { referenceId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const cancelPendingBooking = useStore((s) => s.cancelPendingBooking);

  const [ctx] = useState(() => {
    if (location.state?.paymentCtx) return location.state.paymentCtx;
    try {
      const saved = sessionStorage.getItem(`ecukur_payment_ctx_${referenceId}`);
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });

  const [isPaid, setIsPaid] = useState(Boolean(ctx?.isPaid));
  const [isRejected, setIsRejected] = useState(false);
  const [createdAtIso] = useState(() => ctx?.createdAtIso || new Date().toISOString());
  const [confirmedAtIso, setConfirmedAtIso] = useState(null);
  const [proofSentAtIso, setProofSentAtIso] = useState(null);
  const [lastUpdatedIso, setLastUpdatedIso] = useState(() => ctx?.createdAtIso || new Date().toISOString());
  const [remainingMs, setRemainingMs] = useState(() => {
    if (!ctx?.expiresAt) return 15 * 60 * 1000;
    return Math.max(0, new Date(ctx.expiresAt).getTime() - Date.now());
  });
  const [showQr, setShowQr] = useState(true);
  const [isConfirming, setIsConfirming] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const receiptRef = useRef(null);

  const hasSubmitted = Boolean(confirmedAtIso || proofSentAtIso);
  const supportUrl = useMemo(() => getSupportWhatsappUrl(), []);

  // Selalu mulai dari paling atas halaman setiap masuk / ganti status pembayaran
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
  }, [referenceId, isPaid, isRejected]);

  // Countdown timer
  useEffect(() => {
    if (isPaid || isRejected) return undefined;
    const expiryTime = ctx?.expiresAt
      ? new Date(ctx.expiresAt).getTime()
      : (new Date(createdAtIso).getTime() + 15 * 60 * 1000);
    const timer = setInterval(() => {
      setRemainingMs(Math.max(0, expiryTime - Date.now()));
    }, 1000);
    return () => clearInterval(timer);
  }, [ctx?.expiresAt, createdAtIso, isPaid, isRejected]);

  // Helper mark paid cleanly (saves active ticket for booking)
  const markAsPaid = () => {
    const nowIso = new Date().toISOString();
    setLastUpdatedIso(nowIso);
    setIsPaid(true);
    if (ctx?.type === 'BOOKING' && ctx?.bookingId) {
      const ticketPayload = {
        id: ctx.bookingId,
        ticketToken: ctx.ticketToken,
        barberName: ctx.barberName,
        barberId: ctx.barberId,
        serviceName: ctx.serviceName,
        date: ctx.dateLabel || ctx.date || 'Hari Ini',
        time: ctx.time || '10:00',
        price: ctx.basePrice || ctx.totalAmount || 0,
        servicePrice: ctx.servicePrice ?? (ctx.basePrice || 0),
        shippingFee: ctx.shippingFee || 0,
        distanceKm: ctx.distanceKm ?? null,
        bookingMode: ctx.bookingMode || 'studio',
        customerAddress: ctx.customerAddress || '',
        customerLat: ctx.customerLat ?? null,
        customerLng: ctx.customerLng ?? null,
        paymentMethod: 'QRIS (Terverifikasi)',
        savedAt: Date.now()
      };
      try {
        localStorage.setItem('ecukur_active_ticket', JSON.stringify(ticketPayload));
      } catch {}
    }
  };

  // Determine normalized payment category
  const rawType = String(ctx?.type || 'BOOKING').toUpperCase();
  const paymentCategory = rawType.startsWith('PLAN')
    ? 'PLAN'
    : rawType === 'WALK_IN_QRIS'
      ? 'WALK_IN_QRIS'
      : rawType === 'TIP'
        ? 'TIP'
        : 'BOOKING';

  // Realtime polling every 2.5 seconds
  const checkStatusOnce = async () => {
    if (!ctx) return false;
    // 1. Booking pelanggan (via ticket tracking RPC)
    if (paymentCategory === 'BOOKING' && ctx.bookingId && ctx.ticketToken && isSupabaseConfigured) {
      const { booking } = await fetchBookingTracking(ctx.bookingId, ctx.ticketToken);
      if (booking && (booking.paymentStatus === 'PAID' || booking.status === 'CONFIRMED' || booking.status === 'COMPLETED')) {
        markAsPaid();
        return true;
      }
      if (booking && ['CANCELLED', 'EXPIRED'].includes(String(booking.status || '').toUpperCase())) {
        setLastUpdatedIso(new Date().toISOString());
        setIsRejected(true);
        return false;
      }
      return false;
    }
    // 2. Walk-in POS QRIS (check bookings table directly)
    if (paymentCategory === 'WALK_IN_QRIS' && ctx.bookingId && isSupabaseConfigured && supabase) {
      const { data } = await supabase
        .from('bookings')
        .select('booking_status, payment_status')
        .eq('id', ctx.bookingId)
        .maybeSingle();
      if (data && (data.payment_status === 'PAID' || data.booking_status === 'CONFIRMED' || data.booking_status === 'COMPLETED')) {
        markAsPaid();
        return true;
      }
      if (data && ['CANCELLED', 'EXPIRED'].includes(String(data.booking_status || '').toUpperCase())) {
        setLastUpdatedIso(new Date().toISOString());
        setIsRejected(true);
        return false;
      }
      return false;
    }
    // 3. Plan upgrade / Tip / fallback via qris_payments
    const targetRef = ctx.referenceId || referenceId;
    if (targetRef) {
      if (paymentCategory === 'PLAN' && isSupabaseConfigured && supabase) {
        const { data } = await supabase
          .from('qris_payments')
          .select('status')
          .eq('reference_id', targetRef)
          .maybeSingle();
        if (data?.status === 'PAID') {
          markAsPaid();
          return true;
        }
        if (data && ['CANCELLED', 'EXPIRED'].includes(String(data.status || '').toUpperCase())) {
          setLastUpdatedIso(new Date().toISOString());
          setIsRejected(true);
          return false;
        }
      }
      const res = await checkQrisPaymentStatus(targetRef);
      if (res?.success && res.status === 'PAID') {
        markAsPaid();
        return true;
      }
      if (res?.success && ['CANCELLED', 'EXPIRED'].includes(String(res.status || '').toUpperCase())) {
        setLastUpdatedIso(new Date().toISOString());
        setIsRejected(true);
        return false;
      }
    }
    return false;
  };

  // Polling hanya berjalan SETELAH pelanggan menekan "Saya Sudah Transfer" / kirim bukti
  // agar halaman tidak lompat otomatis menjadi Berhasil sebelum pelanggan konfirmasi.
  useEffect(() => {
    if (!hasSubmitted || isPaid || isRejected || !ctx) return undefined;
    let cancelled = false;
    (async () => {
      try {
        if (!cancelled) await checkStatusOnce();
      } catch {}
    })();
    const poll = setInterval(async () => {
      try {
        if (cancelled) return;
        await checkStatusOnce();
      } catch {}
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSubmitted, isPaid, isRejected, ctx?.bookingId, ctx?.referenceId]);

  const handleCopy = async (val, setter) => {
    try {
      await navigator.clipboard.writeText(String(val || ''));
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
          proofCategory: ctx?.type || 'BOOKING',
          referenceId: ctx?.referenceId || referenceId,
          bookingId: ctx?.bookingId || null,
          customerName: ctx?.customerName || 'Pelanggan',
          customerPhone: ctx?.customerPhone || '',
          barberName: ctx?.barberName || '',
          serviceName: ctx?.serviceName || '',
          scheduleText: ctx?.scheduleText || '',
          bookingMode: ctx?.bookingMode || '',
          baseAmount: ctx?.basePrice || 0,
          uniqueCode: ctx?.uniqueCode || null,
          amount: ctx?.totalAmount || 0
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

  const handleCancelAndBack = async () => {
    if (!isPaid && ctx?.bookingId && ctx?.ticketToken) {
      await cancelPendingBooking(ctx.bookingId, ctx.ticketToken, {
        referenceId: ctx.referenceId || referenceId,
        customerName: ctx.customerName || 'Pelanggan',
        barberName: ctx.barberName || '',
        amount: ctx.totalAmount || 0,
        reason: 'Pelanggan membatalkan di halaman pembayaran QRIS'
      });
    }
    try {
      sessionStorage.removeItem(`ecukur_payment_ctx_${referenceId}`);
    } catch {}
    if (ctx?.returnPath) {
      navigate(ctx.returnPath);
    } else {
      navigate('/');
    }
  };

  const handleDownloadReceipt = async () => {
    if (!receiptRef.current) return;
    try {
      setIsDownloading(true);
      const dataUrl = await toPng(receiptRef.current, {
        quality: 0.98,
        pixelRatio: 2.5,
        cacheBust: true,
        backgroundColor: '#FFFFFF'
      });
      const link = document.createElement('a');
      link.download = `Bukti_Bayar_ECUKUR_${ctx?.referenceId || referenceId || 'QRIS'}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Download receipt failed:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  const displayRef = String(ctx?.referenceId || referenceId || 'TRX');
  const shortRef = displayRef.length > 20 ? `${displayRef.slice(0, 12)}…${displayRef.slice(-5)}` : displayRef;

  const flowCopy = useMemo(() => {
    const timeCreated = `${formatDateLongId(createdAtIso)} • ${formatTimeWib(createdAtIso)}`;
    const timeConfirmed = confirmedAtIso ? `${formatDateLongId(confirmedAtIso)} • ${formatTimeWib(confirmedAtIso)}` : null;

    if (paymentCategory === 'WALK_IN_QRIS') {
      return {
        badgeLabel: 'Walk-In POS',
        processingTitle: hasSubmitted ? 'Pembayaran Walk-In diproses' : 'Menunggu scan QRIS Walk-In',
        processingDesc: hasSubmitted
          ? 'Mohon tunggu sebentar, sistem sedang mencocokkan mutasi kasir…'
          : 'Minta pelanggan scan QRIS lalu konfirmasi setelah pembayaran masuk.',
        paidTitle: 'Pembayaran Walk-In Lunas!',
        paidDesc: 'Transaksi offline telah terverifikasi dan tercatat ke laporan kasir.',
        backLabel: 'Kembali ke Dashboard POS',
        cancelLabel: 'Batalkan Tagihan QRIS',
        rejectedDesc: 'Admin belum menemukan dana masuk untuk tagihan Walk-In ini, atau tagihan telah dibatalkan.',
        steps: [
          {
            key: 'created',
            title: 'Tagihan kasir dibuat',
            time: timeCreated,
            desc: 'Nominal layanan walk-in dan kode unik siap dibayar.',
            state: 'done'
          },
          {
            key: 'waiting',
            title: 'Pelanggan scan QRIS',
            time: timeCreated,
            desc: hasSubmitted ? 'QRIS telah ditampilkan ke pelanggan.' : 'Arahkan pelanggan untuk scan QRIS di bawah.',
            state: hasSubmitted ? 'done' : 'active'
          },
          {
            key: 'received',
            title: 'Pembayaran diterima',
            time: timeConfirmed,
            desc: proofSentAtIso
              ? 'Bukti bayar pelanggan telah dikirim ke admin.'
              : confirmedAtIso
                ? 'Menunggu konfirmasi mutasi kasir...'
                : 'Klik "Saya Sudah Transfer" setelah pelanggan membayar.',
            state: proofSentAtIso ? 'done' : confirmedAtIso ? 'active' : 'pending'
          },
          {
            key: 'verified',
            title: 'Verifikasi nominal & mutasi',
            time: null,
            desc: hasSubmitted ? 'Admin sedang mencocokkan nominal dengan mutasi.' : 'Belum selesai.',
            state: hasSubmitted ? 'active' : 'pending'
          },
          {
            key: 'completed',
            title: 'Tercatat di laporan POS',
            time: null,
            desc: 'Transaksi akan otomatis masuk ke statistik dashboard barber.',
            state: 'pending'
          }
        ]
      };
    }

    if (paymentCategory === 'PLAN') {
      return {
        badgeLabel: 'Langganan Paket',
        processingTitle: hasSubmitted ? 'Aktivasi Paket sedang diproses' : 'Menunggu pembayaran paket',
        processingDesc: hasSubmitted
          ? 'Tim kami sedang memverifikasi pembayaran untuk mengaktifkan paket Anda…'
          : 'Scan QRIS sesuai nominal tepat termasuk kode unik untuk aktivasi.',
        paidTitle: 'Paket Berhasil Diaktifkan!',
        paidDesc: 'Terima kasih! Masa aktif langganan akun barber Anda telah diperpanjang.',
        backLabel: 'Kembali ke Dashboard Barber',
        cancelLabel: 'Batalkan / Ganti Paket',
        rejectedDesc: 'Pembayaran paket belum ditemukan oleh admin atau tagihan telah dibatalkan.',
        steps: [
          {
            key: 'created',
            title: 'Permintaan paket dibuat',
            time: timeCreated,
            desc: ctx?.serviceName || 'Rincian paket langganan berhasil disiapkan.',
            state: 'done'
          },
          {
            key: 'waiting',
            title: 'Menunggu transfer QRIS paket',
            time: timeCreated,
            desc: hasSubmitted ? 'Instruksi QRIS paket telah ditampilkan.' : 'Transfer persis hingga 3 digit kode unik terakhir.',
            state: hasSubmitted ? 'done' : 'active'
          },
          {
            key: 'received',
            title: 'Pembayaran diterima',
            time: timeConfirmed,
            desc: proofSentAtIso
              ? 'Bukti transfer paket telah dikirim ke admin.'
              : confirmedAtIso
                ? 'Menunggu pemeriksaan mutasi paket...'
                : 'Klik "Saya Sudah Transfer" setelah selesai membayar.',
            state: proofSentAtIso ? 'done' : confirmedAtIso ? 'active' : 'pending'
          },
          {
            key: 'verified',
            title: 'Verifikasi & aktivasi langganan',
            time: null,
            desc: hasSubmitted ? 'Admin sedang mencocokkan mutasi & memperpanjang masa aktif.' : 'Belum selesai.',
            state: hasSubmitted ? 'active' : 'pending'
          },
          {
            key: 'completed',
            title: 'Paket aktif di akun Anda',
            time: null,
            desc: 'Fitur paket langsung terbuka penuh setelah verifikasi selesai.',
            state: 'pending'
          }
        ]
      };
    }

    if (paymentCategory === 'TIP') {
      return {
        badgeLabel: 'Tip / Apresiasi',
        processingTitle: hasSubmitted ? 'Tip Anda sedang diproses' : 'Menunggu pembayaran Tip QRIS',
        processingDesc: hasSubmitted
          ? 'Mohon tunggu sebentar, sistem sedang memverifikasi apresiasi Anda…'
          : 'Scan QRIS untuk mengirimkan tip kepada barber pilihan Anda.',
        paidTitle: 'Terima Kasih atas Tipnya!',
        paidDesc: 'Apresiasi Anda sudah terverifikasi dan diteruskan ke barber.',
        backLabel: 'Kembali ke Profil Barber',
        cancelLabel: 'Batalkan Tip',
        rejectedDesc: 'Dana tip belum ditemukan oleh admin atau transaksi telah dibatalkan.',
        steps: [
          {
            key: 'created',
            title: 'Nominal tip dipilih',
            time: timeCreated,
            desc: ctx?.serviceName || 'Apresiasi untuk barber berhasil dibuat.',
            state: 'done'
          },
          {
            key: 'waiting',
            title: 'Menunggu scan QRIS tip',
            time: timeCreated,
            desc: hasSubmitted ? 'QRIS tip telah ditampilkan.' : 'Silakan selesaikan transfer melalui QRIS.',
            state: hasSubmitted ? 'done' : 'active'
          },
          {
            key: 'received',
            title: 'Tip diterima',
            time: timeConfirmed,
            desc: proofSentAtIso
              ? 'Bukti transfer tip telah dikirim ke admin.'
              : confirmedAtIso
                ? 'Menunggu konfirmasi mutasi tip...'
                : 'Klik "Saya Sudah Transfer" setelah membayar.',
            state: proofSentAtIso ? 'done' : confirmedAtIso ? 'active' : 'pending'
          },
          {
            key: 'verified',
            title: 'Verifikasi & pencatatan saldo',
            time: null,
            desc: hasSubmitted ? 'Nominal tip sedang dicocokkan untuk masuk ke saldo barber.' : 'Belum selesai.',
            state: hasSubmitted ? 'active' : 'pending'
          },
          {
            key: 'completed',
            title: 'Tip masuk ke barber',
            time: null,
            desc: 'Tanda terima apresiasi akan tampil di halaman ini.',
            state: 'pending'
          }
        ]
      };
    }

    // Default: BOOKING
    return {
      badgeLabel: 'Booking Jadwal',
      processingTitle: hasSubmitted ? 'Pembayaran Booking diproses' : 'Menunggu pembayaran Booking',
      processingDesc: hasSubmitted
        ? 'Mohon tunggu beberapa saat, sistem sedang memeriksa mutasi untuk mengaktifkan E-Tiket…'
        : 'Scan QRIS lalu konfirmasi setelah selesai transfer untuk mengunci jadwal.',
      paidTitle: 'Booking Berhasil!',
      paidDesc: 'E-Tiket digital Anda sudah aktif dan jadwal telah dikonfirmasi.',
      backLabel: 'Kembali ke Beranda',
      cancelLabel: 'Batalkan / Ubah Jadwal',
      rejectedDesc: 'Admin belum menemukan dana masuk untuk booking ini, atau jadwal telah dibatalkan.',
      steps: [
        {
          key: 'created',
          title: 'Pesanan booking dibuat',
          time: timeCreated,
          desc: 'Detail jadwal dan nominal booking berhasil dibuat.',
          state: 'done'
        },
        {
          key: 'waiting',
          title: 'Menunggu pembayaran QRIS',
          time: timeCreated,
          desc: hasSubmitted ? 'Instruksi QRIS telah ditampilkan.' : 'Silakan lakukan pembayaran melalui QRIS.',
          state: hasSubmitted ? 'done' : 'active'
        },
        {
          key: 'received',
          title: 'Pembayaran diterima',
          time: timeConfirmed,
          desc: proofSentAtIso
            ? 'Bukti transfer telah diteruskan ke admin.'
            : confirmedAtIso
              ? 'Menunggu konfirmasi dari sistem...'
              : 'Klik "Saya Sudah Transfer" setelah membayar.',
          state: proofSentAtIso ? 'done' : confirmedAtIso ? 'active' : 'pending'
        },
        {
          key: 'verified',
          title: 'Verifikasi & penerbitan E-Tiket',
          time: null,
          desc: hasSubmitted ? 'Nominal dan referensi transaksi akan dicocokkan.' : 'Belum selesai.',
          state: hasSubmitted ? 'active' : 'pending'
        },
        {
          key: 'completed',
          title: 'Booking terkonfirmasi',
          time: null,
          desc: 'E-Tiket dan bukti pembayaran akan tersedia di sini.',
          state: 'pending'
        }
      ]
    };
  }, [paymentCategory, createdAtIso, confirmedAtIso, proofSentAtIso, hasSubmitted, ctx?.serviceName]);

  const steps = flowCopy.steps;

  if (!ctx) {
    return (
      <div className="min-h-screen bg-[#171717] text-white flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full bg-white text-[#171717] flex items-center justify-center p-2.5 mb-4">
          <RazorEMark className="w-full h-full" color="#171717" />
        </div>
        <h1 className="font-display font-bold text-lg">Sesi Pembayaran Tidak Ditemukan</h1>
        <p className="text-xs text-neutral-400 mt-1.5 max-w-xs leading-relaxed">
          Data tagihan mungkin sudah kedaluwarsa atau dibuka dari tab baru. Silakan kembali untuk membuat pesanan baru.
        </p>
        <Link
          to="/"
          className="mt-5 px-5 py-2.5 rounded-xl bg-white text-[#171717] text-xs font-bold hover:bg-neutral-200 transition-colors"
        >
          Kembali ke Beranda
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#171717] flex justify-center font-sans antialiased">
      <div className="w-full max-w-md min-h-screen bg-[#171717] flex flex-col relative shadow-2xl">
        {/* ─── TOP APP BAR (MIRIP FLIP) ─── */}
        <header className="sticky top-0 z-30 h-14 px-4 flex items-center justify-between bg-[#171717]/95 backdrop-blur-md text-white">
          <button
            type="button"
            onClick={handleCancelAndBack}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Kembali"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-1.5 select-none">
            <div className="w-5 h-5 rounded-full bg-white text-[#171717] flex items-center justify-center p-1">
              <RazorEMark className="w-full h-full" color="#171717" />
            </div>
            <span className="font-sora font-extrabold text-base tracking-tight lowercase">
              e cukur
            </span>
          </div>

          <button
            type="button"
            disabled={isRefreshing}
            onClick={async () => {
              if (isRefreshing) return;
              setIsRefreshing(true);
              try {
                await checkStatusOnce();
                setLastUpdatedIso(new Date().toISOString());
              } finally {
                setTimeout(() => setIsRefreshing(false), 500);
              }
            }}
            className="w-9 h-9 rounded-full hover:bg-white/10 disabled:opacity-60 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Muat ulang status pembayaran"
            title="Cek status pembayaran"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </header>

        {/* ─── A0. STATE: DITOLAK / BELUM MASUK ─── */}
        {isRejected ? (
          <div className="flex-1 flex flex-col">
            <div className="px-6 pt-8 pb-8 text-center text-white">
              <div className="w-16 h-16 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-400 flex items-center justify-center mx-auto">
                <XCircle className="w-9 h-9" />
              </div>
              <h1 className="font-display font-extrabold text-2xl tracking-tight mt-4">
                Pembayaran Belum Ditemukan
              </h1>
              <p className="text-xs text-neutral-300 mt-1.5 max-w-[270px] mx-auto leading-relaxed">
                {flowCopy.rejectedDesc}
              </p>
            </div>

            <div className="flex-1 bg-white rounded-t-[28px] px-5 pt-6 pb-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs text-neutral-500 block">Total Tagihan</span>
                    <div className="font-display font-extrabold text-2xl text-[#171717] font-mono mt-0.5">
                      Rp {Number(ctx.totalAmount || 0).toLocaleString('id-ID')}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold shrink-0">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Ditolak</span>
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-[#F7F6F2] border border-neutral-200 text-xs text-neutral-600 leading-relaxed">
                  Jika Anda merasa <strong>sudah mentransfer</strong>, silakan hubungi Customer Service resmi E-CUKUR dengan melampirkan bukti transfer dan ID Transaksi <code className="font-mono font-bold text-[#171717]">{shortRef}</code>.
                </div>
              </div>

              <div className="space-y-2.5">
                <a
                  href={supportUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3.5 bg-[#171717] hover:bg-neutral-800 text-white font-bold text-xs rounded-2xl transition-colors flex items-center justify-center gap-2"
                >
                  <Headphones className="w-4 h-4" />
                  <span>Hubungi Customer Service</span>
                </a>
                <button
                  type="button"
                  onClick={() => navigate(ctx.returnPath || '/')}
                  className="w-full py-3 bg-white hover:bg-neutral-50 border border-neutral-300 text-[#171717] font-semibold text-xs rounded-2xl transition-colors cursor-pointer"
                >
                  Buat Pesanan Baru
                </button>
              </div>
            </div>
          </div>
        ) : isPaid ? (
          <div className="flex-1 flex flex-col">
            {/* Dark Hero with Exact Lottie Success Animation */}
            <div className="px-6 pt-2 pb-7 text-center text-white">
              <div className="w-36 h-36 mx-auto -my-2">
                <LottieAnimation
                  animationData={paperPlaneSuccess}
                  loop={false}
                  autoplay={true}
                  className="w-full h-full"
                />
              </div>
              <motion.h1
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="font-display font-extrabold text-2xl tracking-tight mt-1"
              >
                {flowCopy.paidTitle}
              </motion.h1>
              <p className="text-xs text-neutral-300 mt-1.5 max-w-[260px] mx-auto leading-relaxed">
                {flowCopy.paidDesc}
              </p>
            </div>

            {/* Crisp White Bottom Sheet Receipt */}
            <div className="flex-1 bg-white rounded-t-[28px] px-5 pt-6 pb-8 flex flex-col justify-between gap-6">
              <div ref={receiptRef} className="space-y-5 bg-white p-1">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs text-neutral-500 block">Total Pembayaran</span>
                    <div className="font-display font-extrabold text-3xl text-[#171717] tracking-tight font-mono mt-0.5">
                      Rp {Number(ctx.totalAmount || 0).toLocaleString('id-ID')}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Berhasil</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-neutral-100">
                  <div className="min-w-0">
                    <span className="text-[11px] text-neutral-400 block mb-1">ID Transaksi</span>
                    <span className="font-mono font-bold text-[#171717] text-[11px] bg-neutral-100 px-2.5 py-1 rounded-lg inline-block max-w-full truncate">
                      {shortRef}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-neutral-400 block mb-1">Tanggal</span>
                    <span className="font-mono font-bold text-[#171717] text-[11px] bg-neutral-100 px-2.5 py-1 rounded-lg inline-block">
                      {formatDateShortId(lastUpdatedIso)} • {formatTimeWib(lastUpdatedIso).slice(0, 5)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  <h2 className="font-display font-bold text-sm text-[#171717]">Ringkasan Transaksi</h2>
                  <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#F7F6F2] border border-neutral-200/80">
                    <div className="w-11 h-11 rounded-xl bg-[#285844] text-white flex items-center justify-center shrink-0">
                      <Store className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <strong className="text-sm font-bold text-[#171717] block truncate">
                        {ctx.barberName || 'Barber E-CUKUR'}
                      </strong>
                      <span className="text-xs text-neutral-600 block truncate">
                        {ctx.serviceName || 'Layanan Cukur'}
                        {ctx.scheduleText ? ` • ${ctx.scheduleText}` : ''}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-neutral-100 text-xs">
                  <span className="text-neutral-500">Metode Pembayaran</span>
                  <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#171717]">
                    <QrCode className="w-4 h-4 text-[#285844]" />
                    <span>QRIS</span>
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2">
                {ctx.bookingId && ctx.ticketToken && (
                  <Link
                    to={`/tiket/${ctx.bookingId}#t=${encodeURIComponent(ctx.ticketToken)}`}
                    className="w-full py-3.5 bg-[#285844] hover:bg-[#1E4334] text-white font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 shadow-sm active:scale-98"
                  >
                    <Ticket className="w-4 h-4 text-emerald-300" />
                    <span>Buka & Simpan E-Tiket Digital</span>
                  </Link>
                )}

                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={handleDownloadReceipt}
                  className="w-full py-3.5 bg-[#171717] hover:bg-neutral-800 disabled:opacity-50 text-white font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{isDownloading ? 'Menyiapkan Bukti...' : 'Download Bukti'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate(ctx.returnPath || '/')}
                  className="w-full py-3 bg-white hover:bg-neutral-50 border border-neutral-300 text-[#171717] font-semibold text-xs rounded-2xl transition-colors cursor-pointer"
                >
                  {flowCopy.backLabel}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ─── B. STATE: PROSES & TIMELINE (LEFT SCREEN REFERENCE) ─── */
          <div className="flex-1 flex flex-col">
            {/* Dark Hero Banner with Exact Paper Plane Lottie Animation */}
            <div className="relative px-5 pt-2 pb-5 text-white overflow-hidden">
              <div
                aria-hidden="true"
                className="absolute right-0 top-0 bottom-0 w-3.5 opacity-85"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, #b91c1c 0px, #b91c1c 8px, #ffffff 8px, #ffffff 16px, #1e3a8a 16px, #1e3a8a 24px, #ffffff 24px, #ffffff 32px)'
                }}
              />
              <div className="flex items-center gap-3.5 pr-4">
                <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                  <LottieAnimation
                    animationData={paperPlaneProcessing}
                    loop={true}
                    autoplay={true}
                    className="w-full h-full scale-[2.2] origin-center"
                  />
                </div>
                <div className="min-w-0">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold tracking-wide text-emerald-300 uppercase mb-1.5">
                    {flowCopy.badgeLabel}
                  </span>
                  <h1 className="font-display font-extrabold text-base leading-snug">
                    {flowCopy.processingTitle}
                  </h1>
                  <p className="text-xs text-neutral-300 mt-1 leading-snug">
                    {flowCopy.processingDesc}
                  </p>
                </div>
              </div>
            </div>

            {/* White Bottom Sheet */}
            <div className="flex-1 bg-white rounded-t-[28px] px-5 pt-5 pb-8 space-y-5">
              {/* Total Pembayaran + Batas Waktu */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs text-neutral-500 block">Total Pembayaran</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="font-display font-extrabold text-2xl sm:text-3xl text-[#171717] tracking-tight font-mono">
                      Rp {Number(ctx.totalAmount || 0).toLocaleString('id-ID')}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(ctx.totalAmount, setCopiedAmount)}
                      className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-600 cursor-pointer"
                      title="Salin nominal"
                    >
                      {copiedAmount ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {ctx.uniqueCode ? (
                    <span className="text-[10.5px] text-neutral-400">Termasuk kode unik {ctx.uniqueCode}</span>
                  ) : null}
                </div>

                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Batas Waktu</span>
                  </span>
                  <span className={`font-mono font-extrabold text-lg block mt-0.5 ${
                    remainingMs < 3 * 60 * 1000 ? 'text-rose-600' : 'text-[#171717]'
                  }`}>
                    {formatCountdown(remainingMs)}
                  </span>
                </div>
              </div>

              {/* ID Transaksi + Salin */}
              <div className="flex items-center justify-between gap-2 py-3 border-y border-neutral-100">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs text-neutral-500 shrink-0">ID Transaksi</span>
                  <span className="font-mono font-bold text-[#171717] text-[11px] bg-neutral-100 px-2.5 py-1 rounded-lg truncate">
                    {shortRef}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(displayRef, setCopiedId)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-xs font-semibold text-neutral-700 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>

              {/* QRIS Barcode Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#171717]">Kode QRIS Dinamis</span>
                  {hasSubmitted && (
                    <button
                      type="button"
                      onClick={() => setShowQr((v) => !v)}
                      className="text-xs font-semibold text-[#285844] hover:underline cursor-pointer"
                    >
                      {showQr ? 'Sembunyikan' : 'Tampilkan QRIS'}
                    </button>
                  )}
                </div>

                <AnimatePresence initial={false}>
                  {showQr && ctx.qrisImageUrl && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="p-4 bg-[#F7F6F2] rounded-2xl border border-neutral-200 text-center space-y-2.5">
                        <div className="w-44 h-44 mx-auto bg-white p-2.5 rounded-2xl border border-neutral-200 flex items-center justify-center shadow-xs">
                          <img
                            src={ctx.qrisImageUrl}
                            alt="QRIS Dinamis E-CUKUR"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <p className="text-[11px] text-neutral-600 leading-snug">
                          Scan lewat <strong>BCA, Mandiri, BRI, GoPay, OVO, DANA, atau ShopeePay</strong>. Nominal terisi otomatis.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {!hasSubmitted && (
                  <button
                    type="button"
                    disabled={isConfirming}
                    onClick={handleAlreadyTransferred}
                    className="w-full py-3.5 bg-[#285844] hover:bg-[#1E4334] disabled:opacity-60 text-white font-bold text-xs rounded-2xl shadow-sm transition-all cursor-pointer active:scale-98"
                  >
                    {isConfirming ? 'Mengirim Konfirmasi...' : 'Saya Sudah Transfer'}
                  </button>
                )}
              </div>

              {/* Vertical 5-Step Timeline */}
              <div className="pt-1">
                {steps.map((step, idx) => {
                  const isLast = idx === steps.length - 1;
                  const isDone = step.state === 'done';
                  const isActive = step.state === 'active';
                  return (
                    <div key={step.key} className="relative flex gap-3 pb-3.5 last:pb-0">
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
                        className={`flex-1 min-w-0 rounded-xl px-3 py-2 -mt-1 transition-colors ${
                          isActive ? 'bg-[#285844]/8 border border-[#285844]/20' : ''
                        }`}
                      >
                        <p className={`text-xs font-bold leading-snug ${
                          isDone || isActive ? 'text-[#171717]' : 'text-neutral-400'
                        }`}>
                          {step.title}
                        </p>
                        {step.time && (
                          <p className="text-[10.5px] font-mono text-neutral-500 mt-0.5">{step.time}</p>
                        )}
                        <p className={`text-[11px] mt-0.5 leading-snug ${
                          isActive ? 'text-[#285844] font-medium' : 'text-neutral-500'
                        }`}>
                          {step.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Direct-to-Telegram Proof Upload (No Supabase Storage) */}
              <QrisProofUpload
                referenceId={displayRef}
                bookingId={ctx.bookingId}
                type={ctx.type || 'BOOKING'}
                customerName={ctx.customerName || 'Pelanggan'}
                customerPhone={ctx.customerPhone || ''}
                barberName={ctx.barberName || ''}
                serviceName={ctx.serviceName || ''}
                scheduleText={ctx.scheduleText || ''}
                bookingMode={ctx.bookingMode || ''}
                baseAmount={ctx.basePrice || 0}
                uniqueCode={ctx.uniqueCode || null}
                amount={ctx.totalAmount || 0}
                qrisImageUrl={ctx.qrisImageUrl || ''}
                onCheckStatus={checkStatusOnce}
                onProofSent={handleProofSent}
                defaultExpanded={hasSubmitted}
              />

              {/* Last Updated Strip */}
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-neutral-100 text-[11px] text-neutral-600">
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
                className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-2xl border border-neutral-200 hover:border-neutral-300 bg-white hover:bg-neutral-50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-neutral-100 text-[#171717] flex items-center justify-center shrink-0">
                    <Headphones className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-[#171717] block">Butuh bantuan?</span>
                    <span className="text-[11px] text-neutral-500 block truncate">Hubungi Customer Service kami</span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
              </a>

              <button
                type="button"
                onClick={handleCancelAndBack}
                className="w-full py-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-600 font-semibold text-xs rounded-2xl transition-colors cursor-pointer"
              >
                {flowCopy.cancelLabel}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
