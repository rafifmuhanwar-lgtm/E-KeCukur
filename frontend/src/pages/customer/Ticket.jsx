import React, { useState, useEffect, useRef } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { 
  Scissors, 
  Calendar, 
  Clock,
  User,
  MapPin, 
  CheckCircle2, 
  Check, 
  Copy,
  Share2, 
  ExternalLink,
  Printer,
  Download
} from 'lucide-react';
import { toPng, toJpeg } from 'html-to-image';
import { useStore, dbToUiStatus } from '../../store';
import { isSupabaseConfigured } from '../../lib/supabase';
import { fetchBookingTracking } from '../../lib/bookingTracking';
import { RazorEMark } from '../../components/Logo';
import {
  isValidCoords,
  parseCoordsFromGoogleMapsUrl,
  buildGoogleMapsPinUrl,
  buildGoogleMapsDirectionsUrl
} from '../../lib/locationMaps';

export default function CustomerTicket() {
  const { id } = useParams();
  const location = useLocation();
  const bookings = useStore((state) => state.bookings || []);
  const barbers = useStore((state) => state.barbers || []);
  const fetchBookings = useStore((state) => state.fetchBookings);

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const ticketCardRef = useRef(null);

  const formatRupiah = (val) => `Rp ${Number(val || 0).toLocaleString('id-ID')}`;

  const handleDownloadTicket = async (format = 'png') => {
    if (!ticketCardRef.current) return;
    try {
      setIsDownloading(true);
      const isJpg = format === 'jpeg' || format === 'jpg';
      const options = {
        quality: 0.98,
        pixelRatio: 2.5,
        cacheBust: true,
        backgroundColor: '#ffffff'
      };

      const dataUrl = isJpg
        ? await toJpeg(ticketCardRef.current, options)
        : await toPng(ticketCardRef.current, options);

      const fileName = `Tiket_ECUKUR_${booking?.id || 'pass'}.${isJpg ? 'jpg' : 'png'}`;
      const link = document.createElement('a');
      link.download = fileName;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to download ticket image:', err);
      window.print();
    } finally {
      setIsDownloading(false);
    }
  };

  // 1. Cari booking di store atau fetch dari Supabase
  useEffect(() => {
    let isMounted = true;

    async function loadBooking() {
      if (!id) {
        setLoading(false);
        return;
      }

      // Cek di store dulu
      const foundInStore = bookings.find((b) => 
        String(b.id).toLowerCase() === String(id).toLowerCase()
      );

      if (foundInStore) {
        if (isMounted) {
          setBooking(foundInStore);
          setLoading(false);
        }
        return;
      }

      const ticketToken = new URLSearchParams(location.hash.replace(/^#/, '')).get('t')
        || new URLSearchParams(location.search).get('token')
        || (() => {
          try {
            const stored = JSON.parse(localStorage.getItem('ecukur_active_ticket') || 'null');
            return stored?.id === id ? stored.ticketToken : null;
          } catch {
            return null;
          }
        })();

      if (isSupabaseConfigured) {
        const fetchLiveStatus = async () => {
          try {
            const { booking: data } = await fetchBookingTracking(id, ticketToken);
            if (data && isMounted) {
              setBooking({
                id: data.id,
                customerName: data.customerName || 'Pelanggan',
                customerPhone: data.customerPhone || '-',
                barberId: data.barberId || '',
                barberName: data.barberName || 'Barber E-CUKUR',
                capsterId: data.capsterId || null,
                capsterName: data.capsterName || null,
                serviceName: data.serviceName || 'Layanan Cukur',
                date: data.date || 'Hari Ini',
                time: data.startTime ? String(data.startTime).substring(0, 5) : (data.time || '10:00'),
                status: dbToUiStatus(data.status),
                paymentMethod: data.paymentMethod || 'QRIS',
                paymentStatus: data.paymentStatus || 'UNPAID',
                price: Number(data.price) || 0,
                servicePrice: data.servicePrice != null ? Number(data.servicePrice) : Number(data.price) || 0,
                shippingFee: Number(data.shippingFee) || 0,
                distanceKm: data.distanceKm != null ? Number(data.distanceKm) : null,
                bookingMode: data.bookingMode || 'studio',
                customerAddress: data.customerAddress || '',
                customerLat: data.customerLat != null ? Number(data.customerLat) : null,
                customerLng: data.customerLng != null ? Number(data.customerLng) : null,
                createdAt: data.createdAt,
                ticketToken
              });
              setLoading(false);
              return true;
            }
          } catch (e) {
            console.warn('Ticket tracking fetch failed:', e);
          }
          return false;
        };

        const found = await fetchLiveStatus();
        if (found) return;
      }

      // Fetch semua booking bila belum sempat termuat
      if (typeof fetchBookings === 'function') {
        await fetchBookings();
      }
      if (isMounted) setLoading(false);
    }

    loadBooking();

    // Live polling setiap 4 detik agar perubahan status dari admin barber langsung sinkron ke tiket
    let pollTimer = null;
    if (isSupabaseConfigured && id) {
      const ticketTokenForPoll = new URLSearchParams(location.hash.replace(/^#/, '')).get('t')
        || new URLSearchParams(location.search).get('token')
        || (() => {
          try {
            const stored = JSON.parse(localStorage.getItem('ecukur_active_ticket') || 'null');
            return stored?.id === id ? stored.ticketToken : null;
          } catch {
            return null;
          }
        })();

      const pollLive = async () => {
        try {
          const { booking: data } = await fetchBookingTracking(id, ticketTokenForPoll);
          if (data && isMounted) {
            const uiStatus = dbToUiStatus(data.status);
            setBooking((prev) => ({
              ...(prev || {}),
              id: data.id,
              customerName: data.customerName || prev?.customerName || 'Pelanggan',
              customerPhone: data.customerPhone || prev?.customerPhone || '-',
              barberId: data.barberId || prev?.barberId || '',
              barberName: data.barberName || prev?.barberName || 'Barber E-CUKUR',
              capsterId: data.capsterId || prev?.capsterId || null,
              capsterName: data.capsterName || prev?.capsterName || null,
              serviceName: data.serviceName || prev?.serviceName || 'Layanan Cukur',
              date: data.date || prev?.date || 'Hari Ini',
              time: data.startTime ? String(data.startTime).substring(0, 5) : (data.time || prev?.time || '10:00'),
              status: uiStatus,
              paymentMethod: data.paymentMethod || prev?.paymentMethod || 'QRIS',
              paymentStatus: data.paymentStatus || prev?.paymentStatus || 'UNPAID',
              price: Number(data.price) || prev?.price || 0,
              servicePrice: data.servicePrice != null ? Number(data.servicePrice) : (prev?.servicePrice ?? (Number(data.price) || 0)),
              shippingFee: Number(data.shippingFee) || 0,
              distanceKm: data.distanceKm != null ? Number(data.distanceKm) : null,
              bookingMode: data.bookingMode || 'studio',
              customerAddress: data.customerAddress || '',
              customerLat: data.customerLat != null ? Number(data.customerLat) : null,
              customerLng: data.customerLng != null ? Number(data.customerLng) : null,
              createdAt: data.createdAt || prev?.createdAt,
              ticketToken: ticketTokenForPoll
            }));

            if (['Selesai', 'Batal'].includes(uiStatus) && pollTimer) {
              clearInterval(pollTimer);
              pollTimer = null;
            }
          }
        } catch {}
      };

      pollTimer = setInterval(pollLive, 4000);
      const handleVisibility = () => {
        if (document.visibilityState === 'visible') pollLive();
      };
      document.addEventListener('visibilitychange', handleVisibility);

      return () => {
        isMounted = false;
        if (pollTimer) clearInterval(pollTimer);
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }

    return () => {
      isMounted = false;
    };
  }, [id, bookings, fetchBookings, location.hash, location.search]);

  // Simpan ke localStorage agar browser HP mengingat tiket ini (hapus otomatis jika sudah Selesai/Batal atau > 24 jam)
  useEffect(() => {
    if (booking && typeof localStorage !== 'undefined') {
      try {
        const normalizedStatus = String(booking.status || '').trim().toUpperCase();
        if (['SELESAI', 'COMPLETED', 'BATAL', 'CANCELLED', 'EXPIRED'].includes(normalizedStatus)) {
          localStorage.removeItem('ecukur_active_ticket');
          return;
        }

        let existingSavedAt = null;
        try {
          const existing = JSON.parse(localStorage.getItem('ecukur_active_ticket') || 'null');
          if (existing?.id === booking.id && existing?.savedAt) {
            existingSavedAt = Number(existing.savedAt);
          }
        } catch {}

        const savedAt = existingSavedAt || Date.now();
        if (Date.now() - savedAt > 24 * 60 * 60 * 1000) {
          localStorage.removeItem('ecukur_active_ticket');
          return;
        }

        const ticketData = {
          id: booking.id,
          ticketToken: booking.ticketToken,
          barberName: booking.barberName,
          barberId: booking.barberId,
          serviceName: booking.serviceName,
          date: booking.date,
          time: booking.time,
          price: booking.price,
          servicePrice: booking.servicePrice,
          shippingFee: booking.shippingFee || 0,
          distanceKm: booking.distanceKm ?? null,
          bookingMode: booking.bookingMode || 'studio',
          customerAddress: booking.customerAddress || '',
          customerLat: booking.customerLat ?? null,
          customerLng: booking.customerLng ?? null,
          savedAt
        };
        localStorage.setItem('ecukur_active_ticket', JSON.stringify(ticketData));
      } catch {}
    }
  }, [booking]);

  // Cocokkan data barber terkait (untuk foto, alamat, maps)
  const matchedBarber = React.useMemo(() => {
    if (!booking) return null;
    return barbers.find((b) => 
      (booking.barberId && (b.id === booking.barberId || b.slug === booking.barberId)) ||
      (booking.barberName && b.name && b.name.toLowerCase() === booking.barberName.toLowerCase()) ||
      (booking.barberName && b.slug && b.slug.toLowerCase() === booking.barberName.toLowerCase())
    );
  }, [booking, barbers]);

  const formattedBookingCode = booking?.bookingCode || (
    booking?.id
      ? `ECU-${String(booking.id).replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`
      : 'ECU-20251122-001'
  );
  const currentUrl = typeof window !== 'undefined' ? window.location.href : `https://ecukur.biz.id/tiket/${id}`;
  const isPaid = booking?.paymentStatus === 'PAID';

  const copyCode = () => {
    if (!booking) return;
    navigator.clipboard.writeText(formattedBookingCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(currentUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F2F4F7] flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#1B4332] flex items-center justify-center text-white mx-auto animate-pulse">
            <Scissors className="w-6 h-6 animate-spin" />
          </div>
          <p className="text-xs font-semibold text-neutral-600">Memuat tiket elektronik reservasi...</p>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen bg-[#F2F4F7] flex items-center justify-center p-4 text-[#171717]">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <Calendar className="w-7 h-7" />
          </div>
          <h2 className="font-display font-extrabold text-xl">Tiket Tidak Ditemukan</h2>
          <p className="text-xs text-neutral-500 leading-relaxed">
            Tiket dengan ID <code>{id}</code> tidak ditemukan atau telah kedaluwarsa. Pastikan tautan tiket yang Anda buka sudah benar.
          </p>
          <div className="pt-2 flex flex-col gap-2">
            <Link
              to="/"
              className="w-full py-3 bg-[#1B4332] hover:bg-[#143326] text-white font-bold text-xs rounded-xl transition-all shadow-xs"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Jika admin sudah menandai Selesai atau Batal, tiket aktif otomatis hilang / dinonaktifkan
  const normalizedUiStatus = String(booking.status || '').trim().toUpperCase();
  if (['SELESAI', 'COMPLETED', 'BATAL', 'CANCELLED', 'EXPIRED'].includes(normalizedUiStatus)) {
    const isCancelled = ['BATAL', 'CANCELLED', 'EXPIRED'].includes(normalizedUiStatus);
    const backTarget = matchedBarber?.slug ? `/${matchedBarber.slug}` : '/';
    return (
      <div className="min-h-screen bg-[#F2F4F7] flex items-center justify-center p-4 text-[#171717]">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 border border-neutral-200 text-center space-y-4 shadow-sm">
          <div className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto ${
            isCancelled
              ? 'bg-neutral-100 border border-neutral-200 text-neutral-500'
              : 'bg-emerald-50 border border-emerald-200 text-[#1B4332]'
          }`}>
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h2 className="font-display font-extrabold text-xl">
            {isCancelled ? 'Reservasi Dibatalkan' : 'Reservasi Telah Selesai'}
          </h2>
          <p className="text-xs text-neutral-500 leading-relaxed">
            {isCancelled
              ? `Reservasi Anda di ${booking.barberName} telah dibatalkan sehingga tiket ini sudah tidak berlaku.`
              : `Terima kasih telah menggunakan layanan ${booking.barberName}! Layanan Anda sudah selesai dikonfirmasi oleh barbershop sehingga tiket ini otomatis berakhir.`}
          </p>
          <div className="pt-2 flex flex-col gap-2">
            <Link
              to={backTarget}
              className="w-full py-3 bg-[#1B4332] hover:bg-[#143326] text-white font-bold text-xs rounded-xl transition-all shadow-xs"
            >
              {matchedBarber?.slug ? `Booking Lagi di ${booking.barberName}` : 'Kembali ke Beranda'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F2F4F7] text-[#171717] font-sans antialiased flex flex-col selection:bg-[#1B4332] selection:text-white pb-16">
      
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-neutral-200">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 group select-none">
            <div className="w-7 h-7 rounded-full bg-black flex items-center justify-center p-1.5 shadow-2xs group-hover:scale-105 transition-transform">
              <RazorEMark className="w-full h-full text-white" color="#ffffff" />
            </div>
            <span className="font-display font-black text-sm tracking-tight text-[#171717] lowercase">
              e cukur
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyShareLink}
              className="px-3 py-1.5 border border-neutral-200 hover:border-neutral-300 bg-white text-neutral-700 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Tersalin' : 'Bagikan'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-md mx-auto px-4 pt-6 sm:pt-8 w-full space-y-4">

        {/* ─── DIGITAL BARBER PASS CARD (1:1 SESUAI REFERENSI DESAIN) ─── */}
        <motion.div
          ref={ticketCardRef}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative bg-white rounded-[36px] p-6 sm:p-7 border border-neutral-200/90 shadow-2xl shadow-emerald-950/10 overflow-hidden"
        >
          {/* Side Cutout Notches (Efek Fisik Tiket Sobek Samping) */}
          <div className="absolute -left-3.5 top-32 w-7 h-7 rounded-full bg-[#F2F4F7] border border-neutral-200/80 z-20 pointer-events-none" />
          <div className="absolute -right-3.5 top-32 w-7 h-7 rounded-full bg-[#F2F4F7] border border-neutral-200/80 z-20 pointer-events-none" />

          {/* Top Row: Logo & Status Badge */}
          <div className="flex items-center justify-between gap-3 relative z-10">
            <div className="flex items-center gap-2 select-none">
              <div className="w-8 h-8 rounded-full bg-black text-white flex items-center justify-center p-1.5 shadow-xs">
                <RazorEMark className="w-full h-full" color="#ffffff" />
              </div>
              <span className="font-display font-black text-xl text-neutral-900 tracking-tight lowercase">
                e cukur
              </span>
            </div>

            <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold shadow-3xs ${
              booking.status === 'Sedang Dilayani'
                ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                : booking.status === 'Terkonfirmasi' || isPaid
                ? 'bg-[#E8F5E9] text-[#1B4332] border border-[#C8E6C9]'
                : 'bg-amber-50 text-amber-900 border border-amber-200'
            }`}>
              <CheckCircle2 className={`w-3.5 h-3.5 ${
                booking.status === 'Sedang Dilayani' ? 'text-indigo-600' : 'text-[#1B4332]'
              }`} />
              <span>
                {booking.status === 'Sedang Dilayani'
                  ? 'Sedang Dilayani'
                  : booking.status === 'Terkonfirmasi'
                  ? 'Terkonfirmasi'
                  : booking.status === 'Menunggu'
                  ? (isPaid ? 'Lunas • Menunggu' : 'Menunggu Konfirmasi')
                  : (isPaid ? 'Pembayaran Berhasil' : booking.status)}
              </span>
            </div>
          </div>

          {/* Header Title with Background Watermark */}
          <div className="relative pt-4 pb-2">
            {/* Watermark in background on right */}
            <div className="absolute -top-4 -right-4 w-44 h-44 text-[#1B4332]/10 pointer-events-none select-none z-0">
              <RazorEMark className="w-full h-full" color="currentColor" />
            </div>

            <div className="relative z-10">
              <h2 className="font-display font-black text-3xl sm:text-4xl text-[#1B4332] tracking-tight leading-tight mt-0.5">
                Booking Pass
              </h2>
              <p className="text-neutral-500 text-xs mt-1 font-medium">
                Unduh & Simpan Tiket ini. Tunjukkan tiket ini nanti saat jadwal pangkas Anda tiba.
              </p>
            </div>
          </div>

          <div className="border-b border-neutral-100 my-3" />

          {/* Bento Info Cards */}
          <div className="space-y-3 relative z-10">
            
            {/* 1. Nama Pelanggan */}
            <div className="bg-[#F8F9FA] rounded-2xl p-3.5 flex items-center gap-3 border border-neutral-100/90 shadow-3xs">
              <div className="w-10 h-10 rounded-xl bg-neutral-200/70 text-neutral-700 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Nama Pelanggan</span>
                <span className="text-sm sm:text-base font-extrabold text-neutral-900 block truncate mt-0.5">
                  {booking.customerName}
                </span>
              </div>
            </div>

            {/* 2. Nama Barber & Layanan */}
            <div className="bg-[#F8F9FA] rounded-2xl p-3.5 flex items-center justify-between gap-3 border border-neutral-100/90 shadow-3xs">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-neutral-200/70 text-neutral-700 flex items-center justify-center shrink-0">
                  <Scissors className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Nama Barber</span>
                  <span className="text-sm font-extrabold text-neutral-900 block truncate mt-0.5">
                    {booking.barberName}
                  </span>
                  {booking.capsterName && (
                    <span className="text-[11px] text-neutral-500 font-medium block mt-0.5">
                      Capster: <strong className="text-neutral-700">{booking.capsterName}</strong>
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0 border-l border-neutral-200/80 pl-3">
                <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">
                  {booking.bookingMode === 'home_service' ? '🛵 Home Service' : 'Layanan'}
                </span>
                <span className="text-xs font-bold text-[#1B4332] block max-w-[120px] truncate mt-0.5">
                  {booking.serviceName}
                </span>
                <span className="text-[11px] font-mono font-bold text-neutral-500 block mt-0.5">
                  {formatRupiah(booking.price)}
                </span>
                {booking.bookingMode === 'home_service' && Number(booking.shippingFee || 0) > 0 && (
                  <span className="text-[9.5px] font-mono text-amber-800 block">
                    (incl. ongkir {formatRupiah(booking.shippingFee)})
                  </span>
                )}
              </div>
            </div>

            {/* 3. Tanggal Booking & Waktu Booking (2 Kolom Grid) */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#F8F9FA] rounded-2xl p-3.5 flex items-center gap-2.5 border border-neutral-100/90 shadow-3xs">
                <div className="w-9 h-9 rounded-xl bg-neutral-200/70 text-neutral-700 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Tanggal Booking</span>
                  <span className="text-xs font-bold text-neutral-900 block truncate mt-0.5">
                    {booking.date}
                  </span>
                </div>
              </div>

              <div className="bg-[#F8F9FA] rounded-2xl p-3.5 flex items-center gap-2.5 border border-neutral-100/90 shadow-3xs">
                <div className="w-9 h-9 rounded-xl bg-neutral-200/70 text-neutral-700 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Waktu Booking</span>
                  <span className="text-xs font-bold text-neutral-900 block truncate mt-0.5">
                    {booking.time} WIB
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Lokasi Pengerjaan (Home Service vs Studio) */}
            {booking.bookingMode === 'home_service' ? (
              <div className="bg-amber-50/70 rounded-2xl p-3 flex items-start gap-2.5 border border-amber-200/80 shadow-3xs">
                <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs min-w-0 flex-1">
                  <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wider block">
                    🛵 Alamat Cukur Panggilan{booking.distanceKm ? ` • ${booking.distanceKm} km` : ''}
                  </span>
                  <span className="text-neutral-800 block text-[11px] leading-relaxed mt-0.5">
                    {booking.customerAddress || 'Alamat pelanggan'}
                  </span>
                  {isValidCoords({ lat: booking.customerLat, lng: booking.customerLng }) && (
                    <a
                      href={buildGoogleMapsDirectionsUrl(
                        matchedBarber?.features?.locationCoords || parseCoordsFromGoogleMapsUrl(matchedBarber?.mapsUrl),
                        { lat: booking.customerLat, lng: booking.customerLng }
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B4332] hover:underline mt-1"
                    >
                      <span>Buka Rute di Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ) : (() => {
              const barberCoords = matchedBarber?.features?.locationCoords || parseCoordsFromGoogleMapsUrl(matchedBarber?.mapsUrl);
              const mapsLink = matchedBarber?.mapsUrl || (isValidCoords(barberCoords) ? buildGoogleMapsPinUrl(barberCoords.lat, barberCoords.lng) : '');
              if (!matchedBarber?.address && !matchedBarber?.locationCity && !mapsLink) return null;
              return (
                <div className="bg-[#F8F9FA] rounded-2xl p-3 flex items-start gap-2.5 border border-neutral-100/90 shadow-3xs">
                  <MapPin className="w-4 h-4 text-[#1B4332] shrink-0 mt-0.5" />
                  <div className="text-xs min-w-0 flex-1">
                    <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Lokasi Pangkas</span>
                    <span className="text-neutral-700 block text-[11px] leading-relaxed mt-0.5">
                      {matchedBarber?.address || matchedBarber?.locationCity || 'Lihat titik lokasi di peta'}
                    </span>
                    {mapsLink && (
                      <a
                        href={mapsLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B4332] hover:underline mt-1"
                      >
                        <span>Buka Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* 5. Footer Info: Booking ID (Dengan tombol Copy) & Tagline */}
            <div className="pt-3 border-t border-neutral-100 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider block">Booking ID</span>
                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex items-center gap-1.5 font-mono font-black text-xs sm:text-sm text-neutral-900 tracking-wider hover:text-[#1B4332] transition-colors cursor-pointer mt-0.5 group"
                  title="Klik untuk salin Booking ID"
                >
                  <span>{formattedBookingCode}</span>
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-neutral-400 group-hover:text-neutral-700" />
                  )}
                </button>
              </div>
              <div className="text-right">
                <span className="font-serif italic font-bold text-neutral-900 text-xs block leading-tight">Your Barber,</span>
                <span className="font-serif italic font-bold text-neutral-900 text-xs block leading-tight">Just One Click Away.</span>
              </div>
            </div>

          </div>

          {/* Bottom Emerald Wave Accent & Center Notch */}
          <div className="relative -mx-6 sm:-mx-7 -mb-6 sm:-mb-7 mt-5 pt-10 overflow-hidden rounded-b-[36px]">
            <div className="absolute inset-0 bg-gradient-to-tr from-[#1B4332] via-[#2D6A4F] to-[#52B788] opacity-95" />
            <svg className="absolute bottom-0 w-full h-10 text-[#1B4332]" viewBox="0 0 400 60" preserveAspectRatio="none">
              <path d="M0,25 C150,55 250,5 400,25 L400,60 L0,60 Z" fill="currentColor" opacity="0.35" />
            </svg>
            <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[#F2F4F7] z-20 pointer-events-none" />
            <div className="h-4 relative z-10" />
          </div>

        </motion.div>

        {/* ─── ACTION BUTTONS (DOWNLOAD PNG/JPG & PRINT) ─── */}
        <div className="space-y-2.5 pt-2">
          {/* Tombol Unduh Format Gambar (PNG & JPG - Cropped Presisi) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => handleDownloadTicket('png')}
              className="py-3.5 bg-[#1B4332] hover:bg-[#143326] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-50"
              title="Unduh tiket dalam format PNG resolusi tinggi (terpotong rapi sesuai kartu)"
            >
              <Download className="w-4 h-4" />
              <span>{isDownloading ? 'Menyimpan...' : 'Unduh Tiket (PNG)'}</span>
            </button>

            <button
              type="button"
              disabled={isDownloading}
              onClick={() => handleDownloadTicket('jpeg')}
              className="py-3.5 bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-50"
              title="Unduh tiket dalam format JPG tajam (terpotong rapi sesuai kartu)"
            >
              <Download className="w-4 h-4" />
              <span>{isDownloading ? 'Menyimpan...' : 'Unduh Tiket (JPG)'}</span>
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 py-2.5 bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Dokumen</span>
            </button>

            {matchedBarber?.slug && (
              <Link
                to={`/${matchedBarber.slug}`}
                className="flex-1 py-2.5 bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 text-center shadow-2xs"
              >
                <span>Kembali</span>
              </Link>
            )}
          </div>
        </div>

      </main>

    </div>
  );
}