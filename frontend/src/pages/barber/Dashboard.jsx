import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Scissors, 
  User, 
  MapPin, 
  ExternalLink, 
  Copy, 
  Check, 
  Plus, 
  Trash2, 
  Edit3, 
  Eye, 
  Sparkles, 
  BarChart2, 
  Palette, 
  QrCode, 
  Share2, 
  LogOut, 
  CheckCircle2, 
  Clock, 
  Globe, 
  ArrowUpRight,
  X,
  Smartphone,
  Calendar,
  MessageCircle,
  Camera,
  UploadCloud,
  RefreshCw,
  Sliders,
  Users,
  Coffee,
  ArrowDownToLine,
  Landmark,
  Save,
  Wallet,
  TrendingUp,
  Receipt,
  AlertCircle,
  AlertTriangle,
  Crown,
  Download,
  Printer,
  Send,
  ArrowLeft,
  Navigation,
  Banknote
} from 'lucide-react';
import { toPng, toJpeg } from 'html-to-image';
import { useStore, isBookingVisibleInDashboard } from '../../store';
import Logo from '../../components/Logo';
import BarberBioLink from '../customer/BarberBioLink';
import FreeMapPicker from '../../components/FreeMapPicker';
import QrisProofUpload from '../../components/QrisProofUpload';
import PaymentTimelineCard from '../../components/PaymentTimelineCard';
import { compressImage } from '../../lib/imageUploader';
import { getAppDomain } from '../../lib/domain';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { createQrisPayment, getDynamicQrisImageUrl, decodeQrisFromImageFile } from '../../lib/qrisPayment';
import {
  DEFAULT_HOME_SERVICE_CONFIG,
  SERVICE_MODES,
  normalizeServiceMode,
  isValidCoords,
  buildGoogleMapsPinUrl,
  buildGoogleMapsDirectionsUrl
} from '../../lib/locationMaps';

// ─── SUBSCRIPTION MULTI-DURATION PRICING HELPER (Bundling Resmi) ───
const SUBSCRIPTION_DURATIONS = [
  { months: 1, label: '1 Bulan', discountText: null, popular: false },
  { months: 3, label: '3 Bulan', discountText: 'Hemat s.d 15rb', popular: true },
  { months: 6, label: '6 Bulan', discountText: 'Hemat s.d 59rb', popular: false },
  { months: 12, label: '1 Tahun', discountText: 'Hemat s.d 179rb', popular: false }
];

const PLAN_BUNDLES = {
  capster: {
    1: { total: 49000, discount: 0, discountLabel: null },
    3: { total: 139000, discount: 8000, discountLabel: 'Hemat 8rb' },
    6: { total: 265000, discount: 29000, discountLabel: 'Hemat 29rb' },
    12: { total: 499000, discount: 89000, discountLabel: 'Hemat 89rb' }
  },
  barber: {
    1: { total: 99000, discount: 0, discountLabel: null },
    3: { total: 282000, discount: 15000, discountLabel: 'Hemat 15rb' },
    6: { total: 535000, discount: 59000, discountLabel: 'Hemat 59rb' },
    12: { total: 1009000, discount: 179000, discountLabel: 'Hemat 179rb' }
  }
};

const getPlanPrice = (planType, months = 1) => {
  const type = planType === 'barber' ? 'barber' : 'capster';
  const bundle = PLAN_BUNDLES[type][months] || PLAN_BUNDLES[type][1];
  const baseMonthly = type === 'barber' ? 99000 : 49000;
  const originalAmount = baseMonthly * months;
  const effectiveMonthly = Math.round(bundle.total / months);

  return {
    amount: bundle.total,
    total: bundle.total,
    discount: bundle.discount,
    discountLabel: bundle.discountLabel,
    originalAmount,
    normalTotal: originalAmount,
    effectiveMonthly,
    baseMonthly
  };
};

const calculateNewExpiryDate = (currentExpiryIso, monthsToAdd = 1) => {
  const current = currentExpiryIso ? new Date(currentExpiryIso) : null;
  const isStillValid = current && !isNaN(current.getTime()) && current.getTime() > Date.now();
  const base = isStillValid ? new Date(current.getTime()) : new Date();
  base.setMonth(base.getMonth() + Number(monthsToAdd || 1));
  return base.toISOString();
};
import { DEFAULT_OPERATING_HOURS, generateTimeSlots, isSlotInBreakTime } from '../../lib/operatingHours';

const computeWeeklyChartData = (bookingsList) => {
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const now = Date.now();
  const last7 = [];
  const list = Array.isArray(bookingsList) ? bookingsList : [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * 24 * 60 * 60 * 1000);
    const dayName = days[d.getDay()];
    const isoDate = d.toISOString().split('T')[0];
    const count = list.filter(b => {
      if (!b) return false;
      let bDate = '';
      if (typeof b.createdAt === 'string') {
        bDate = b.createdAt.split('T')[0];
      } else if (typeof b.date === 'string') {
        bDate = b.date;
      }
      return bDate === isoDate;
    }).length;
    last7.push({ day: dayName, count });
  }
  const maxVal = Math.max(...last7.map(x => x.count), 5);
  return { last7, maxVal };
};

const PERIOD_OPTIONS = [
  { id: 'today', label: 'Hari Ini' },
  { id: 'yesterday', label: 'Kemarin' },
  { id: 'week', label: '1 Minggu' },
  { id: 'month', label: '1 Bulan' },
  { id: 'all', label: 'Semua Riwayat' }
];

const getRecordTimestamp = (record) => {
  if (!record) return 0;
  const raw = record.createdAt || record.dateIso || record.date || record.created_at;
  if (!raw) return 0;
  const t = new Date(raw).getTime();
  return Number.isNaN(t) ? 0 : t;
};

const isRecordInPeriod = (record, period, referenceTimestamp = Date.now()) => {
  if (!record || period === 'all') return true;
  const targetTime = getRecordTimestamp(record);
  if (!targetTime) return false;

  const targetDate = new Date(targetTime);
  const refDate = new Date(referenceTimestamp);

  const getDayStr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const targetDayStr = getDayStr(targetDate);
  const todayStr = getDayStr(refDate);

  if (period === 'today') {
    const diff = referenceTimestamp - targetTime;
    return targetDayStr === todayStr || (diff >= 0 && diff <= 24 * 60 * 60 * 1000);
  }

  if (period === 'yesterday') {
    const yDate = new Date(refDate);
    yDate.setDate(refDate.getDate() - 1);
    return targetDayStr === getDayStr(yDate);
  }

  if (period === 'week') {
    const diff = referenceTimestamp - targetTime;
    return diff >= 0 && diff <= 7 * 24 * 60 * 60 * 1000;
  }

  if (period === 'month') {
    const diff = referenceTimestamp - targetTime;
    return diff >= 0 && diff <= 30 * 24 * 60 * 60 * 1000;
  }

  return true;
};

export default function BarberDashboard() {
  const appDomain = getAppDomain();
  const navigate = useNavigate();

  // Zustand state
  const barbers = useStore((state) => state.barbers);
  const setActiveBarberId = useStore((state) => state.setActiveBarberId);
  const updateBarber = useStore((state) => state.updateBarber);
  const addBarberService = useStore((state) => state.addBarberService);
  const updateBarberService = useStore((state) => state.updateBarberService);
  const deleteBarberService = useStore((state) => state.deleteBarberService);
  const toggleBarberService = useStore((state) => state.toggleBarberService);
  const addBarberLookbook = useStore((state) => state.addBarberLookbook);
  const deleteBarberLookbook = useStore((state) => state.deleteBarberLookbook);
  const addBarberCustomLink = useStore((state) => state.addBarberCustomLink);
  const deleteBarberCustomLink = useStore((state) => state.deleteBarberCustomLink);
  const toggleBarberCustomLink = useStore((state) => state.toggleBarberCustomLink);
  const addBarberTeamMember = useStore((state) => state.addBarberTeamMember);
  const deleteBarberTeamMember = useStore((state) => state.deleteBarberTeamMember);
  const updateBarberTeamMember = useStore((state) => state.updateBarberTeamMember);
  const updateBarberTippingConfig = useStore((state) => state.updateBarberTippingConfig);
  const requestBarberWithdrawal = useStore((state) => state.requestBarberWithdrawal);
  const bookings = useStore((state) => state.bookings);
  const updateBookingStatus = useStore((state) => state.updateBookingStatus);
  const addWalkInTransaction = useStore((state) => state.addWalkInTransaction);
  const uploadBarberPhoto = useStore((state) => state.uploadBarberPhoto);
  const uploadBarberPortfolioPhoto = useStore((state) => state.uploadBarberPortfolioPhoto);
  const uploadBarberBanner = useStore((state) => state.uploadBarberBanner);
  const fetchBookingsFromSupabase = useStore((state) => state.fetchBookingsFromSupabase);
  const subscribeToBookings = useStore((state) => state.subscribeToBookings);
  const signOutUser = useStore((state) => state.signOutUser);
  const activeBarber = useStore((state) => state.activeBarber);
  const authUser = useStore((state) => state.authUser);
  const isLoading = useStore((state) => state.isLoading);
  const matchActiveBarber = useStore((state) => state.matchActiveBarber);
  const [unreadChatSummary, setUnreadChatSummary] = useState({ userId: '', count: 0 });
  const unreadChatCount = unreadChatSummary.userId === authUser?.id ? unreadChatSummary.count : 0;
  const [nowTimestamp, setNowTimestamp] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTimestamp(Date.now());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // File upload state & ref
  const fileInputRef = useRef(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  // Banner Header upload state & ref
  const bannerFileInputRef = useRef(null);
  const [isCompressingBanner, setIsCompressingBanner] = useState(false);
  const [pendingBannerPreview, setPendingBannerPreview] = useState(null);
  const [pendingBannerFile, setPendingBannerFile] = useState(null);
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [bannerStats, setBannerStats] = useState(null);

  const [searchParams] = useSearchParams();
  const querySlug = (searchParams.get('slug') || searchParams.get('id') || '').toLowerCase().trim();
  const queryTab = searchParams.get('tab');

  // Auth Protection: Jika belum login, redirect ke /login
  useEffect(() => {
    if (!isLoading && !authUser && isSupabaseConfigured) {
      navigate('/login');
      return;
    }
    if (authUser) {
      matchActiveBarber(authUser);
    }
  }, [authUser, isLoading, matchActiveBarber, navigate]);

  // Match barber by query parameter (e.g. ?slug=ojean)
  useEffect(() => {
    if (querySlug && barbers.length > 0) {
      const match = barbers.find(b => 
        (b.slug && b.slug.toLowerCase() === querySlug) || 
        (b.id && b.id.toLowerCase() === querySlug) ||
        (b.name && b.name.toLowerCase() === querySlug)
      );
      if (match && (!activeBarber || activeBarber.id !== match.id)) {
        setActiveBarberId(match.id);
      }
    }
  }, [querySlug, barbers, activeBarber, setActiveBarberId]);

  // Active Barber Data: Utamakan query slug -> profil user yang sedang login -> activeBarber
  const queryMatchedBarber = querySlug ? barbers.find((b) => 
    (b.slug && b.slug.toLowerCase() === querySlug) || 
    (b.id && b.id.toLowerCase() === querySlug) ||
    (b.name && b.name.toLowerCase() === querySlug)
  ) : null;

  const userMatchedBarber = authUser ? barbers.find((b) => 
    b.user_id === authUser.id || b.email?.toLowerCase() === authUser.email?.toLowerCase()
  ) : null;

  const barber = queryMatchedBarber || userMatchedBarber || activeBarber;

  useEffect(() => {
    if (!isSupabaseConfigured || !authUser?.id) {
      return undefined;
    }

    let active = true;
    const refreshUnreadChatCount = async () => {
      const { data, error } = await supabase
        .from('conversations')
        .select('barber_unread_count')
        .eq('barber_id', authUser.id);

      if (error) {
        console.error('Unable to load unread consultation count:', error);
        return;
      }

      if (active) {
        setUnreadChatSummary({
          userId: authUser.id,
          count: (data || []).reduce(
            (total, conversation) => total + (Number(conversation.barber_unread_count) || 0),
            0
          )
        });
      }
    };

    refreshUnreadChatCount();
    const channel = supabase
      .channel(`dashboard-chat-unread:${authUser.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'conversations',
        filter: `barber_id=eq.${authUser.id}`
      }, refreshUnreadChatCount)
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error(`Consultation unread Realtime subscription failed: ${status}`);
        }
      });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [authUser?.id]);

  // Sync Supabase Bookings on mount & setup realtime subscription
  useEffect(() => {
    if (typeof fetchBookingsFromSupabase === 'function') {
      fetchBookingsFromSupabase();
    }
    if (typeof subscribeToBookings === 'function') {
      const unsubscribe = subscribeToBookings();
      return () => {
        if (typeof unsubscribe === 'function') unsubscribe();
      };
    }
  }, [fetchBookingsFromSupabase, subscribeToBookings]);

  // Filter bookings for this barber (memoized to avoid unnecessary re-filtering)
  const barberBookings = React.useMemo(() => {
    if (!barber) return [];
    const barberId = String(barber.id || '').toLowerCase().trim();
    const barberSlug = String(barber.slug || '').toLowerCase().trim();
    const barberName = String(barber.name || '').toLowerCase().trim();

    return bookings.filter((b) => {
      const bBarberId = String(b.barberId || '').toLowerCase().trim();
      const bBarberName = String(b.barberName || '').toLowerCase().trim();

      if (barberId && bBarberId === barberId) return true;
      if (barberSlug && (bBarberId === barberSlug || bBarberName === barberSlug)) return true;
      if (barberName && bBarberName === barberName) return true;
      return false;
    });
  }, [barber, bookings]);

  // Daftar yang tampil di tab Reservasi: hanya booking yang sudah bayar / terkonfirmasi (bukan Batal/Expired/Belum Bayar),
  // dan riwayat Selesai otomatis hilang setelah 24 jam (tetap tersimpan di Statistik)
  const visibleReservasiBookings = React.useMemo(() => {
    const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
    const finishedStatuses = ['Selesai', 'COMPLETED'];

    return barberBookings.filter((b) => {
      if (!isBookingVisibleInDashboard(b)) {
        return false;
      }

      if (!finishedStatuses.includes(b.status)) {
        return true;
      }

      const createdAtMs = b.createdAt ? new Date(b.createdAt).getTime() : NaN;
      let appointmentMs = NaN;
      if (b.date && /^\d{4}-\d{2}-\d{2}$/.test(String(b.date))) {
        const timePart = b.time && /^\d{2}:\d{2}/.test(String(b.time)) ? String(b.time).slice(0, 5) : '00:00';
        appointmentMs = new Date(`${b.date}T${timePart}:00`).getTime();
      }

      const validTimes = [createdAtMs, appointmentMs].filter((t) => Number.isFinite(t));
      if (validTimes.length === 0) return true;

      const latestRefMs = Math.max(...validTimes);
      return nowTimestamp - latestRefMs <= TWENTY_FOUR_HOURS_MS;
    });
  }, [barberBookings, nowTimestamp]);

  const weeklyChartData = React.useMemo(
    () => computeWeeklyChartData(barberBookings.filter(isBookingVisibleInDashboard)),
    [barberBookings]
  );

  // Finansial Terpadu (Layanan Booking + Tip Kopi)
  const paidBookings = React.useMemo(() => {
    return barberBookings.filter(b => 
      b.paymentStatus === 'PAID' || 
      b.status === 'Terkonfirmasi' || 
      b.status === 'Selesai' || 
      b.status === 'CONFIRMED' || 
      b.status === 'COMPLETED'
    );
  }, [barberBookings]);

  const qrisPaidBookings = React.useMemo(() => {
    return paidBookings.filter(b => b.paymentMethod === 'QRIS');
  }, [paidBookings]);

  const totalQrisBookingRevenue = React.useMemo(() => {
    return qrisPaidBookings.reduce((sum, b) => sum + (Number(b.price) || 0), 0);
  }, [qrisPaidBookings]);

  const tipsList = React.useMemo(() => {
    return Array.isArray(barber?.tipsHistory) ? barber.tipsHistory : [];
  }, [barber]);

  // Notifikasi tip baru dalam 24 jam terakhir (otomatis refresh/hilang setiap 24 jam ganti hari)
  const recentTipsCount = React.useMemo(() => {
    const now = nowTimestamp;
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;

    return tipsList.filter((t) => {
      if (!t) return false;
      const rawDate = t.date || t.createdAt;
      if (!rawDate) return false;
      const tipTime = new Date(rawDate).getTime();
      if (Number.isNaN(tipTime)) return false;
      return (now - tipTime) <= twentyFourHoursMs && (now - tipTime) >= 0;
    }).length;
  }, [tipsList, nowTimestamp]);

  const totalTipRevenue = React.useMemo(() => {
    return tipsList.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  }, [tipsList]);

  const totalWithdrawn = React.useMemo(() => {
    return (barber?.withdrawalsHistory || [])
      .filter((w) => w.status !== 'Ditolak / Dibatalkan' && w.status !== 'Ditolak')
      .reduce((acc, w) => acc + (Number(w.amount) || 0), 0);
  }, [barber]);

  const getPayoutNotifKeys = (w) => {
    if (!w) return [];
    const status = String(w.status || '').trim();
    const keys = [];
    if (w.id) keys.push(`${w.id}`, `${w.id}:${status}`);
    if (w.referenceId) keys.push(`${w.referenceId}`, `${w.referenceId}:${status}`);
    if (keys.length === 0) keys.push(`${w.date || ''}-${w.amount || 0}:${status}`);
    return keys;
  };

  const [dismissedPayoutNotifs, setDismissedPayoutNotifs] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('ecukur_dismissed_payout_notifs') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const handleDismissPayoutNotif = (wd) => {
    const keysToAdd = getPayoutNotifKeys(wd);
    setDismissedPayoutNotifs((prev) => {
      const next = Array.from(new Set([...prev, ...keysToAdd]));
      try {
        localStorage.setItem('ecukur_dismissed_payout_notifs', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const isPayoutDismissed = (wd) => {
    if (!wd) return true;
    const keys = getPayoutNotifKeys(wd);
    return keys.some((k) => dismissedPayoutNotifs.includes(k));
  };

  // Hanya tampilkan 1 notifikasi penarikan paling baru saja (tidak menumpuk atau muncul ulang setelah ditutup)
  const latestWithdrawalRecord = (barber?.withdrawalsHistory || [])[0] || null;
  const latestPendingWd =
    latestWithdrawalRecord &&
    (latestWithdrawalRecord.status === 'Menunggu' || latestWithdrawalRecord.status === 'Menunggu Transfer')
      ? latestWithdrawalRecord
      : null;
  const latestCompletedWd =
    latestWithdrawalRecord &&
    (latestWithdrawalRecord.status === 'Berhasil Ditransfer' || latestWithdrawalRecord.status === 'Selesai') &&
    !isPayoutDismissed(latestWithdrawalRecord)
      ? latestWithdrawalRecord
      : null;
  const latestRejectedWd =
    latestWithdrawalRecord &&
    (latestWithdrawalRecord.status === 'Ditolak / Dibatalkan' || latestWithdrawalRecord.status === 'Ditolak') &&
    !isPayoutDismissed(latestWithdrawalRecord)
      ? latestWithdrawalRecord
      : null;

  // Sistem Settlement H+1:
  // - Transaksi QRIS & Tip yang LUNAS hari ini masuk ke Saldo Settlement (otomatis cair besok / H+1).
  // - Transaksi QRIS & Tip dari kemarin & sebelumnya (txDate < today) masuk ke Saldo Bisa Ditarik.
  // - Pembayaran Tunai Walk-In langsung diterima barber di tempat (tidak masuk saldo platform).
  const todayLocalKey = new Date(nowTimestamp).toLocaleDateString('en-CA');

  const {
    settledQrisBookingRevenue,
    todayQrisBookingRevenue,
    settledTipRevenue,
    todayTipRevenue
  } = React.useMemo(() => {
    const toLocalDayKey = (raw) => {
      if (!raw) return '';
      if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
        return raw.trim();
      }
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-CA');
    };

    let settledQris = 0;
    let todayQris = 0;
    qrisPaidBookings.forEach((b) => {
      const amt = Number(b.price) || 0;
      const key = toLocalDayKey(b.paidAt || b.createdAt || b.date);
      if (key && key >= todayLocalKey) {
        todayQris += amt;
      } else {
        settledQris += amt;
      }
    });

    let settledTips = 0;
    let todayTips = 0;
    tipsList.forEach((t) => {
      const amt = Number(t.amount) || 0;
      const key = toLocalDayKey(t.date || t.createdAt);
      if (key && key >= todayLocalKey) {
        todayTips += amt;
      } else {
        settledTips += amt;
      }
    });

    return {
      settledQrisBookingRevenue: settledQris,
      todayQrisBookingRevenue: todayQris,
      settledTipRevenue: settledTips,
      todayTipRevenue: todayTips
    };
  }, [qrisPaidBookings, tipsList, todayLocalKey]);

  const pendingWithdrawalAmount = React.useMemo(() => {
    return (barber?.withdrawalsHistory || [])
      .filter((w) => w.status === 'Menunggu' || w.status === 'Menunggu Transfer')
      .reduce((acc, w) => acc + (Number(w.amount) || 0), 0);
  }, [barber?.withdrawalsHistory]);

  const settlementBalance = todayQrisBookingRevenue + todayTipRevenue;
  const availableBalance = Math.max(0, settledQrisBookingRevenue + settledTipRevenue - totalWithdrawn);

  // Gabungan Aktivitas Transaksi Masuk Lengkap (Online + Walk-In + Tip Kopi)
  const allCombinedTransactions = React.useMemo(() => {
    const list = [];
    paidBookings.forEach(b => {
      const isWalkIn = b.bookingSource === 'WALK_IN';
      const methodLabel = b.paymentMethod === 'QRIS' ? 'QRIS' : 'Tunai';
      list.push({
        id: b.id,
        type: 'BOOKING',
        source: isWalkIn ? 'Walk-In' : 'Online',
        paymentMethod: methodLabel,
        title: `Layanan: ${b.serviceName || 'Layanan Barbershop'}`,
        customerName: b.customerName || 'Pelanggan',
        amount: Number(b.price) || 0,
        date: b.createdAt || b.date,
        badge: isWalkIn ? 'Walk-In' : 'Reservasi'
      });
    });
    tipsList.forEach(t => {
      list.push({
        id: t.id,
        type: 'TIP',
        source: 'Online',
        paymentMethod: 'QRIS',
        title: `Tip Kopi: ${t.coffeeLabel || 'Traktir Kopi'}`,
        customerName: t.customerName || 'Pelanggan Setia',
        amount: Number(t.amount) || 0,
        date: t.date,
        badge: 'Tip Kopi'
      });
    });
    return list.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
  }, [paidBookings, tipsList]);

  // 15 Transaksi Terkini untuk tampilan tabel dashboard
  const combinedRecentTransactions = React.useMemo(() => {
    return allCombinedTransactions.slice(0, 15);
  }, [allCombinedTransactions]);

  // Active Main Tab
  const [activeTab, setActiveTab] = useState(queryTab || 'profile');

  // Filter Periode Riwayat Tip Kopi & Statistik (today, yesterday, week, month, all)
  const [tipsFilterPeriod, setTipsFilterPeriod] = useState('today');
  const [statsFilterPeriod, setStatsFilterPeriod] = useState('today');

  const parseTipRecipient = (tip) => {
    const rawName = String(tip?.customerName || 'Pelanggan Setia');
    const match = rawName.match(/\s*\[Untuk:\s*([^\]]+)\]\s*$/i);
    if (match) {
      return {
        cleanCustomerName: rawName.replace(match[0], '').trim() || 'Pelanggan Setia',
        capsterRecipient: match[1].trim()
      };
    }
    return {
      cleanCustomerName: rawName,
      capsterRecipient: tip?.capsterName || 'Studio / Umum'
    };
  };

  // Filtered Tip List untuk Tab Tip
  const filteredTipsList = React.useMemo(() => {
    return tipsList.filter(t => isRecordInPeriod(t, tipsFilterPeriod, nowTimestamp));
  }, [tipsList, tipsFilterPeriod, nowTimestamp]);

  const filteredTipsTotal = React.useMemo(() => {
    return filteredTipsList.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  }, [filteredTipsList]);

  // Rekap Tip per Capster (agar tip yang masuk lewat QRIS Studio tetap tercatat per capster)
  const filteredTipsByCapster = React.useMemo(() => {
    const summaryMap = new Map();
    filteredTipsList.forEach((t) => {
      const { capsterRecipient } = parseTipRecipient(t);
      const key = capsterRecipient || 'Studio / Umum';
      const existing = summaryMap.get(key) || { name: key, count: 0, total: 0 };
      existing.count += 1;
      existing.total += Number(t.amount) || 0;
      summaryMap.set(key, existing);
    });
    return Array.from(summaryMap.values()).sort((a, b) => b.total - a.total);
  }, [filteredTipsList]);

  // Filtered Statistik & Finansial untuk Tab Statistik (hanya transaksi yang sudah bayar/terkonfirmasi)
  const statsBookings = React.useMemo(() => {
    return barberBookings.filter((b) => isBookingVisibleInDashboard(b) && isRecordInPeriod(b, statsFilterPeriod, nowTimestamp));
  }, [barberBookings, statsFilterPeriod, nowTimestamp]);

  const statsPaidBookings = React.useMemo(() => {
    return statsBookings.filter(b => 
      b.paymentStatus === 'PAID' || 
      b.status === 'Terkonfirmasi' || 
      b.status === 'Selesai' || 
      b.status === 'Sudah Bayar' || 
      b.status === 'CONFIRMED' || 
      b.status === 'COMPLETED'
    );
  }, [statsBookings]);

  const statsTipsList = React.useMemo(() => {
    return tipsList.filter(t => isRecordInPeriod(t, statsFilterPeriod, nowTimestamp));
  }, [tipsList, statsFilterPeriod, nowTimestamp]);

  const statsBookingRevenue = React.useMemo(() => {
    return statsPaidBookings.reduce((sum, b) => sum + (Number(b.price) || 0), 0);
  }, [statsPaidBookings]);

  const statsQrisRevenue = React.useMemo(() => {
    return statsPaidBookings
      .filter(b => b.paymentMethod === 'QRIS')
      .reduce((sum, b) => sum + (Number(b.price) || 0), 0);
  }, [statsPaidBookings]);

  const statsCashRevenue = React.useMemo(() => {
    return statsPaidBookings
      .filter(b => b.paymentMethod !== 'QRIS')
      .reduce((sum, b) => sum + (Number(b.price) || 0), 0);
  }, [statsPaidBookings]);

  const statsWalkInCount = React.useMemo(() => {
    return statsPaidBookings.filter(b => b.bookingSource === 'WALK_IN').length;
  }, [statsPaidBookings]);

  const statsOnlineCount = React.useMemo(() => {
    return statsPaidBookings.filter(b => b.bookingSource !== 'WALK_IN').length;
  }, [statsPaidBookings]);

  const statsTipRevenue = React.useMemo(() => {
    return statsTipsList.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  }, [statsTipsList]);

  const statsCombinedRevenue = statsBookingRevenue + statsTipRevenue;

  // ─── REKAP KEPALA & OMSET PER CAPSTER (MENGIKUTI FILTER PERIODE STATISTIK) ───
  const capsterPerformanceStats = React.useMemo(() => {
    const members = Array.isArray(barber?.teamMembers) ? barber.teamMembers : [];
    const map = new Map();

    members.forEach((m) => {
      map.set(String(m.id), {
        id: String(m.id),
        name: m.name || 'Capster',
        specialty: m.specialty || '',
        totalHeads: 0,
        onlineHeads: 0,
        walkInHeads: 0,
        revenue: 0
      });
    });

    const unassigned = {
      id: '__UNASSIGNED__',
      name: 'Umum / Tanpa Capster',
      specialty: '',
      totalHeads: 0,
      onlineHeads: 0,
      walkInHeads: 0,
      revenue: 0
    };

    statsPaidBookings.forEach((b) => {
      const bCapId = b.capsterId ? String(b.capsterId) : '';
      const bCapName = String(b.capsterName || b.barberName || '').trim().toLowerCase();
      const matchedMember = members.find(
        (m) =>
          (bCapId && String(m.id) === bCapId) ||
          (bCapName && String(m.name || '').trim().toLowerCase() === bCapName)
      );

      const target = matchedMember ? map.get(String(matchedMember.id)) : unassigned;
      if (!target) return;

      target.totalHeads += 1;
      if (b.bookingSource === 'WALK_IN') {
        target.walkInHeads += 1;
      } else {
        target.onlineHeads += 1;
      }
      target.revenue += Number(b.price) || 0;
    });

    const list = Array.from(map.values());
    if (unassigned.totalHeads > 0) {
      list.push(unassigned);
    }

    return list.sort((a, b) => (b.totalHeads - a.totalHeads) || (b.revenue - a.revenue));
  }, [barber?.teamMembers, statsPaidBookings]);

  // Hitungan kepala hari ini untuk Strip Status Capster Live di Tab Reservasi
  const todayCapsterHeadcounts = React.useMemo(() => {
    const members = Array.isArray(barber?.teamMembers) ? barber.teamMembers : [];
    const todayKey = new Date(nowTimestamp).toLocaleDateString('en-CA');
    const counts = {};

    members.forEach((m) => {
      counts[String(m.id)] = 0;
    });

    paidBookings.forEach((b) => {
      const createdKey = b.createdAt ? new Date(b.createdAt).toLocaleDateString('en-CA') : '';
      const isToday = b.date === todayKey || createdKey === todayKey;
      if (!isToday) return;

      const bCapId = b.capsterId ? String(b.capsterId) : '';
      const bCapName = String(b.capsterName || b.barberName || '').trim().toLowerCase();
      const matchedMember = members.find(
        (m) =>
          (bCapId && String(m.id) === bCapId) ||
          (bCapName && String(m.name || '').trim().toLowerCase() === bCapName)
      );
      if (matchedMember) {
        counts[String(matchedMember.id)] = (counts[String(matchedMember.id)] || 0) + 1;
      }
    });

    return counts;
  }, [barber?.teamMembers, paidBookings, nowTimestamp]);
  
  // Mobile drawer toggle for phone preview
  const [showMobilePreview, setShowMobilePreview] = useState(false);

  // Toast notification
  const [toastMsg, setToastMsg] = useState('');
  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  // ─── WALK-IN / OFFLINE KASIR MINI POS STATE & HANDLERS ───
  const [isWalkInModalOpen, setIsWalkInModalOpen] = useState(false);
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [walkInQrisData, setWalkInQrisData] = useState(null);
  const [walkInQrisSuccess, setWalkInQrisSuccess] = useState(false);
  const [walkInForm, setWalkInForm] = useState({
    serviceId: '',
    serviceName: '',
    isCustomService: false,
    price: '',
    customerName: '',
    capsterId: '',
    capsterName: '',
    paymentMethod: 'CASH'
  });

  const handleOpenWalkInModal = () => {
    const activeServices = (barber?.services || []).filter(s => s.isActive !== false);
    const firstSvc = activeServices[0] || null;
    const members = Array.isArray(barber?.teamMembers) ? barber.teamMembers : [];
    const firstCapster = members[0] || null;

    setWalkInForm({
      serviceId: firstSvc ? firstSvc.id : '',
      serviceName: firstSvc ? firstSvc.name : '',
      isCustomService: !firstSvc,
      price: firstSvc ? String(firstSvc.price || '') : '',
      customerName: '',
      capsterId: firstCapster ? firstCapster.id : '',
      capsterName: firstCapster ? firstCapster.name : '',
      paymentMethod: 'CASH'
    });
    setWalkInQrisData(null);
    setWalkInQrisSuccess(false);
    setWalkInSubmitting(false);
    setIsWalkInModalOpen(true);
  };

  const handleCloseWalkInModal = async () => {
    if (walkInQrisData?.bookingId && !walkInQrisSuccess) {
      try {
        await updateBookingStatus(walkInQrisData.bookingId, 'Batal');
      } catch {
        // ignore cancellation cleanup error
      }
      if (typeof fetch === 'function') {
        fetch('/api/telegram/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'QRIS_CANCELLED',
            bookingId: walkInQrisData.bookingId,
            referenceId: walkInQrisData.referenceId || walkInQrisData.bookingId,
            customerName: walkInForm.customerName.trim() || 'Pelanggan Walk-In',
            barberName: barber?.name || '',
            amount: walkInQrisData.totalAmount || 0,
            reason: 'QRIS Walk-In dibatalkan kasir sebelum dibayar'
          })
        }).catch(() => {});
      }
    }
    setIsWalkInModalOpen(false);
    setWalkInQrisData(null);
    setWalkInQrisSuccess(false);
  };

  const handleSubmitWalkIn = async (e) => {
    e.preventDefault();
    if (!barber?.id) return;
    const svcName = (walkInForm.serviceName || '').trim();
    const numericPrice = Number(walkInForm.price || 0);
    if (!svcName) {
      showToast('Pilih atau isi nama layanan terlebih dahulu');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 1000) {
      showToast('Masukkan nominal harga minimal Rp 1.000');
      return;
    }

    setWalkInSubmitting(true);
    try {
      const res = await addWalkInTransaction({
        barberId: barber.id,
        barberName: barber.name,
        serviceId: walkInForm.isCustomService ? null : (walkInForm.serviceId || null),
        serviceName: svcName,
        price: numericPrice,
        paymentMethod: walkInForm.paymentMethod,
        customerName: walkInForm.customerName.trim() || 'Pelanggan Walk-In',
        capsterId: walkInForm.capsterId || null,
        capsterName: walkInForm.capsterName || null
      });

      if (!res?.success || !res.booking) {
        showToast(res?.error || 'Gagal mencatat transaksi walk-in');
        setWalkInSubmitting(false);
        return;
      }

      if (walkInForm.paymentMethod === 'CASH') {
        showToast('✓ Transaksi Walk-In Tunai berhasil dicatat!');
        setIsWalkInModalOpen(false);
        setWalkInSubmitting(false);
        return;
      }

      // Alur QRIS E-Cukur (Utama via gateway /api; fallback QRIS dinamis hanya di dev lokal)
      const bookingId = res.booking.id;
      let qrisPayload = null;
      let qrisErrorMsg = '';

      try {
        const qrisRes = await createQrisPayment({
          type: 'BOOKING',
          bookingId,
          barberId: barber.id,
          customerName: walkInForm.customerName.trim() || 'Pelanggan Walk-In',
          amount: Math.round(numericPrice)
        });

        if (qrisRes?.success && qrisRes?.payment) {
          qrisPayload = {
            bookingId,
            referenceId: qrisRes.payment.referenceId,
            baseAmount: qrisRes.payment.baseAmount || Math.round(numericPrice),
            uniqueCode: qrisRes.payment.uniqueCode,
            totalAmount: qrisRes.payment.totalAmount,
            qrisImageUrl: qrisRes.payment.qrisImageUrl || qrisRes.payment.qrImageUrl || getDynamicQrisImageUrl(qrisRes.payment.totalAmount),
            expiresAt: qrisRes.payment.expiresAt
          };
        } else {
          qrisErrorMsg = qrisRes?.error || qrisRes?.message || '';
        }
      } catch (err) {
        qrisErrorMsg = err?.message || '';
      }

      if (!qrisPayload) {
        if (!import.meta.env.DEV) {
          showToast(qrisErrorMsg || 'Tagihan QRIS Walk-In gagal dibuat di server. Silakan coba lagi.');
          return;
        }
        const uniqueCode = Math.floor(100 + Math.random() * 899);
        const totalAmount = Math.round(numericPrice) + uniqueCode;
        const refId = `ECK-WALKIN-${Date.now().toString(36).toUpperCase()}-${uniqueCode}`;
        const qrImg = getDynamicQrisImageUrl(totalAmount);
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

        qrisPayload = {
          bookingId,
          referenceId: refId,
          baseAmount: Math.round(numericPrice),
          uniqueCode,
          totalAmount,
          qrisImageUrl: qrImg,
          expiresAt
        };
      }

      const paymentCtx = {
        type: 'WALK_IN_QRIS',
        referenceId: qrisPayload.referenceId,
        bookingId,
        customerName: walkInForm.customerName || 'Pelanggan Walk-In',
        barberName: barber?.name || 'Barbershop',
        barberId: barber?.id || null,
        serviceName: walkInForm.serviceName || 'Layanan Walk-In',
        scheduleText: 'Walk-In Kasir POS',
        bookingMode: 'walk_in',
        basePrice: qrisPayload.baseAmount || numericPrice,
        uniqueCode: qrisPayload.uniqueCode,
        totalAmount: qrisPayload.totalAmount,
        qrisImageUrl: qrisPayload.qrisImageUrl,
        expiresAt: qrisPayload.expiresAt,
        createdAtIso: new Date().toISOString(),
        returnPath: '/barber/dashboard'
      };
      try {
        sessionStorage.setItem(`ecukur_payment_ctx_${qrisPayload.referenceId}`, JSON.stringify(paymentCtx));
      } catch {}
      setIsWalkInModalOpen(false);
      setWalkInQrisData(null);
      setWalkInQrisSuccess(false);
      navigate(`/pembayaran/${encodeURIComponent(qrisPayload.referenceId)}`, { state: { paymentCtx } });
    } catch (err) {
      showToast(err?.message || 'Terjadi kesalahan saat membuat transaksi');
    } finally {
      setWalkInSubmitting(false);
    }
  };

  // Polling status pembayaran QRIS Walk-In setiap 2.5 detik
  useEffect(() => {
    if (!isWalkInModalOpen || !walkInQrisData?.bookingId || walkInQrisSuccess) return;
    if (!isSupabaseConfigured || !supabase) return;

    const timer = setInterval(async () => {
      try {
        const { data } = await supabase
          .from('bookings')
          .select('booking_status, payment_status')
          .eq('id', walkInQrisData.bookingId)
          .maybeSingle();

        if (
          data &&
          (data.payment_status === 'PAID' ||
            data.booking_status === 'CONFIRMED' ||
            data.booking_status === 'COMPLETED')
        ) {
          setWalkInQrisSuccess(true);
          fetchBookingsFromSupabase(true);
          showToast('✓ Pembayaran QRIS Walk-In terverifikasi otomatis!');
        }
      } catch {
        // ignore transient poll errors
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [isWalkInModalOpen, walkInQrisData?.bookingId, walkInQrisSuccess, fetchBookingsFromSupabase]);

  // Operating Hours State
  const [openTimeInput, setOpenTimeInput] = useState('');
  const [closeTimeInput, setCloseTimeInput] = useState('');
  const [slotIntervalInput, setSlotIntervalInput] = useState(0);
  const [bufferMinutesInput, setBufferMinutesInput] = useState(null);
  const [breakEnabledInput, setBreakEnabledInput] = useState(null);
  const [breakStartInput, setBreakStartInput] = useState('');
  const [breakEndInput, setBreakEndInput] = useState('');
  const [breakFridayStartInput, setBreakFridayStartInput] = useState('');
  const [breakFridayEndInput, setBreakFridayEndInput] = useState('');
  const [isSavingHours, setIsSavingHours] = useState(false);

  const barberHours = barber?.features?.operatingHours;
  const effectiveOpenTime = openTimeInput || barberHours?.open || DEFAULT_OPERATING_HOURS.open;
  const effectiveCloseTime = closeTimeInput || barberHours?.close || DEFAULT_OPERATING_HOURS.close;
  const effectiveSlotInterval = slotIntervalInput || Number(barberHours?.slotInterval) || DEFAULT_OPERATING_HOURS.slotInterval;
  const effectiveBufferMinutes = bufferMinutesInput !== null ? bufferMinutesInput : (Number(barberHours?.bufferMinutes) || 0);
  const effectiveBreakEnabled = breakEnabledInput !== null ? breakEnabledInput : (barberHours?.breakTime?.enabled ?? false);
  const effectiveBreakStart = breakStartInput || barberHours?.breakTime?.start || DEFAULT_OPERATING_HOURS.breakTime.start;
  const effectiveBreakEnd = breakEndInput || barberHours?.breakTime?.end || DEFAULT_OPERATING_HOURS.breakTime.end;
  const effectiveBreakFridayStart = breakFridayStartInput || barberHours?.breakTime?.fridayStart || DEFAULT_OPERATING_HOURS.breakTime.fridayStart;
  const effectiveBreakFridayEnd = breakFridayEndInput || barberHours?.breakTime?.fridayEnd || DEFAULT_OPERATING_HOURS.breakTime.fridayEnd;

  const handleSaveOperatingHours = async () => {
    if (!barber?.id) return;
    setIsSavingHours(true);
    const newHours = {
      open: effectiveOpenTime,
      close: effectiveCloseTime,
      slotInterval: effectiveSlotInterval,
      bufferMinutes: effectiveBufferMinutes,
      breakTime: {
        enabled: effectiveBreakEnabled,
        start: effectiveBreakStart,
        end: effectiveBreakEnd,
        fridayStart: effectiveBreakFridayStart,
        fridayEnd: effectiveBreakFridayEnd
      }
    };
    const updatedFeatures = {
      ...(barber?.features || {}),
      operatingHours: newHours
    };
    const res = await updateBarber(barber.id, { features: updatedFeatures });
    setIsSavingHours(false);
    if (res?.success) {
      showToast('🎉 Jam operasional & istirahat studio berhasil disimpan!');
    } else {
      showToast('Gagal menyimpan jam operasional: ' + (res?.error || 'terjadi kesalahan'));
    }
  };

  const previewHoursConfig = useMemo(() => ({
    open: effectiveOpenTime,
    close: effectiveCloseTime,
    slotInterval: effectiveSlotInterval,
    bufferMinutes: effectiveBufferMinutes,
    breakTime: {
      enabled: effectiveBreakEnabled,
      start: effectiveBreakStart,
      end: effectiveBreakEnd,
      fridayStart: effectiveBreakFridayStart,
      fridayEnd: effectiveBreakFridayEnd
    }
  }), [effectiveOpenTime, effectiveCloseTime, effectiveSlotInterval, effectiveBufferMinutes, effectiveBreakEnabled, effectiveBreakStart, effectiveBreakEnd, effectiveBreakFridayStart, effectiveBreakFridayEnd]);

  const previewSlots = useMemo(() => {
    return generateTimeSlots(previewHoursConfig);
  }, [previewHoursConfig]);

  // Modals state
  const [isAddServiceOpen, setIsAddServiceOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [newServiceName, setNewServiceName] = useState('');
  const [newServicePrice, setNewServicePrice] = useState('');
  const [newServiceDuration, setNewServiceDuration] = useState('45m');
  const [newServiceTag, setNewServiceTag] = useState('Best Seller');
  const [newServiceDesc, setNewServiceDesc] = useState('');
  const [newServiceMode, setNewServiceMode] = useState('studio');

  // Home Service & Basecamp Location Config State
  const [hsPricePerKmInput, setHsPricePerKmInput] = useState(null);
  const [hsMaxRadiusInput, setHsMaxRadiusInput] = useState(null);
  const [hsFreeRadiusInput, setHsFreeRadiusInput] = useState(null);
  const [hsMinFeeInput, setHsMinFeeInput] = useState(null);
  const [isSavingHomeService, setIsSavingHomeService] = useState(false);

  const savedHomeService = barber?.features?.homeService || {};
  const effectiveHsPricePerKm = hsPricePerKmInput !== null ? hsPricePerKmInput : (savedHomeService.pricePerKm ?? DEFAULT_HOME_SERVICE_CONFIG.pricePerKm);
  const effectiveHsMaxRadius = hsMaxRadiusInput !== null ? hsMaxRadiusInput : (savedHomeService.maxRadiusKm ?? DEFAULT_HOME_SERVICE_CONFIG.maxRadiusKm);
  const effectiveHsFreeRadius = hsFreeRadiusInput !== null ? hsFreeRadiusInput : (savedHomeService.freeRadiusKm ?? DEFAULT_HOME_SERVICE_CONFIG.freeRadiusKm);
  const effectiveHsMinFee = hsMinFeeInput !== null ? hsMinFeeInput : (savedHomeService.minShippingFee ?? DEFAULT_HOME_SERVICE_CONFIG.minShippingFee);

  const handleSaveHomeServiceConfig = async () => {
    if (!barber?.id) return;
    setIsSavingHomeService(true);
    const updatedFeatures = {
      ...(barber?.features || {}),
      homeService: {
        enabled: true,
        pricePerKm: Math.max(0, Number(effectiveHsPricePerKm) || 0),
        maxRadiusKm: Math.max(1, Number(effectiveHsMaxRadius) || 15),
        freeRadiusKm: Math.max(0, Number(effectiveHsFreeRadius) || 0),
        minShippingFee: Math.max(0, Number(effectiveHsMinFee) || 0)
      }
    };
    const res = await updateBarber(barber.id, { features: updatedFeatures });
    setIsSavingHomeService(false);
    if (res?.success) {
      showToast('🛵 Pengaturan tarif ongkir Home Service berhasil disimpan!');
    } else {
      showToast('Gagal menyimpan pengaturan ongkir: ' + (res?.error || 'terjadi kesalahan'));
    }
  };

  const handleSelectBasecampCoords = async (coords, suggestedAddress) => {
    if (!barber?.id || !isValidCoords(coords)) return;
    const generatedMapsUrl = buildGoogleMapsPinUrl(coords.lat, coords.lng);
    const updatedFeatures = {
      ...(barber?.features || {}),
      location: true,
      locationCoords: coords
    };
    const updates = {
      features: updatedFeatures,
      mapsUrl: generatedMapsUrl
    };
    if (suggestedAddress && !String(barber.address || '').trim()) {
      updates.address = suggestedAddress;
    }
    await updateBarber(barber.id, updates);
    showToast('📍 Titik lokasi barber berhasil diperbarui!');
  };

  const [profileStats, setProfileStats] = useState(null);

  // Lookbook / Portofolio modal state
  const [isAddLookbookOpen, setIsAddLookbookOpen] = useState(false);
  const [newLookbookTitle, setNewLookbookTitle] = useState('');
  const [newLookbookImg, setNewLookbookImg] = useState('');
  const [newLookbookTag, setNewLookbookTag] = useState('Daily Vibe');
  const [lookbookFile, setLookbookFile] = useState(null);
  const [isCompressingLookbook, setIsCompressingLookbook] = useState(false);
  const [lookbookCompressionStats, setLookbookCompressionStats] = useState(null);
  const [isDraggingLookbook, setIsDraggingLookbook] = useState(false);
  const lookbookFileInputRef = useRef(null);

  const [isAddLinkOpen, setIsAddLinkOpen] = useState(false);
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');

  // Team Member modal state
  const [isAddTeamOpen, setIsAddTeamOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamSpecialty, setNewTeamSpecialty] = useState('');
  const [newTeamSchedule, setNewTeamSchedule] = useState('Setiap Hari');
  const [newTeamPhoto, setNewTeamPhoto] = useState('');
  const [teamPhotoStats, setTeamPhotoStats] = useState(null);
  const [isCompressingTeamPhoto, setIsCompressingTeamPhoto] = useState(false);
  const [updatingCapsterId, setUpdatingCapsterId] = useState(null);
  const teamPhotoInputRef = useRef(null);
  const [newTeamQrisString, setNewTeamQrisString] = useState('');
  const [newTeamQrisMerchant, setNewTeamQrisMerchant] = useState('');
  const [isDecodingTeamQris, setIsDecodingTeamQris] = useState(false);
  const teamQrisInputRef = useRef(null);
  const memberQrisTargetIdRef = useRef(null);
  const memberQrisInputRef = useRef(null);

  const handleDecodeNewTeamQris = async (file) => {
    if (!file) return;
    setIsDecodingTeamQris(true);
    const res = await decodeQrisFromImageFile(file);
    setIsDecodingTeamQris(false);
    if (!res.success) {
      showToast(res.error || 'Gagal membaca QRIS dari gambar');
      return;
    }
    setNewTeamQrisString(res.qrisString);
    setNewTeamQrisMerchant(res.merchantName || '');
    showToast(`✓ QRIS terbaca${res.merchantName ? `: ${res.merchantName}` : '!'}`);
  };

  const handleUploadMemberQris = async (file) => {
    const targetId = memberQrisTargetIdRef.current;
    if (!file || !targetId) return;
    setUpdatingCapsterId(targetId);
    const res = await decodeQrisFromImageFile(file);
    if (!res.success) {
      setUpdatingCapsterId(null);
      showToast(res.error || 'Gagal membaca QRIS dari gambar');
      return;
    }
    await updateBarberTeamMember(barber.id, targetId, {
      qrisString: res.qrisString,
      qrisMerchant: res.merchantName || ''
    });
    setUpdatingCapsterId(null);
    showToast(`✓ QRIS pribadi capster tersimpan${res.merchantName ? ` (${res.merchantName})` : ''}!`);
  };

  // Smart Start Cutting Modal State
  const [startCuttingModal, setStartCuttingModal] = useState({
    isOpen: false,
    member: null,
    selectedTarget: 'WALK_IN' // 'WALK_IN' | bookingId
  });
  const [selectedCapsterFilter, setSelectedCapsterFilter] = useState('ALL');

  // Auto-Sync 2 Arah: Saat admin mengubah status booking di tab Reservasi, status capster otomatis ikut ter-update
  const handleBookingActionWithCapsterSync = async (booking, nextUiStatus, shortCode) => {
    const result = await updateBookingStatus(booking.id, nextUiStatus);
    if (!result?.success) {
      showToast(`Gagal mengubah booking: ${result?.error || 'akses ditolak'}`);
      return;
    }

    if (isBarberPlan && Array.isArray(barber?.teamMembers) && barber.teamMembers.length > 0) {
      const targetCapsterName = String(booking.capsterName || booking.barberName || '').trim().toLowerCase();
      const matchedCapster = barber.teamMembers.find((m) =>
        (booking.capsterId && String(m.id) === String(booking.capsterId)) ||
        (targetCapsterName && String(m.name || '').trim().toLowerCase() === targetCapsterName)
      );

      if (nextUiStatus === 'Sedang Dilayani' && matchedCapster) {
        const updatedMembers = barber.teamMembers.map((m) =>
          m.id === matchedCapster.id
            ? {
                ...m,
                status: 'CUTTING',
                activeBookingId: booking.id,
                activeCustomerName: booking.customerName || 'Pelanggan',
                cuttingStartedAt: new Date().toISOString()
              }
            : m
        );
        await updateBarber(barber.id, { teamMembers: updatedMembers });
        showToast(`✂️ ${matchedCapster.name} mulai melayani ${booking.customerName || 'pelanggan'}!`);
        return;
      }

      if (nextUiStatus === 'Selesai' || nextUiStatus === 'Batal') {
        const hasBoundCapster = barber.teamMembers.some(
          (m) =>
            String(m.activeBookingId || '') === String(booking.id) ||
            (matchedCapster && m.id === matchedCapster.id && m.status === 'CUTTING')
        );
        if (hasBoundCapster) {
          const updatedMembers = barber.teamMembers.map((m) =>
            String(m.activeBookingId || '') === String(booking.id) ||
            (matchedCapster && m.id === matchedCapster.id && m.status === 'CUTTING')
              ? {
                  ...m,
                  status: 'AVAILABLE',
                  activeBookingId: null,
                  activeCustomerName: null,
                  cuttingStartedAt: null
                }
              : m
          );
          await updateBarber(barber.id, { teamMembers: updatedMembers });
        }
      }
    }

    const labelMap = {
      Terkonfirmasi: `Booking ${shortCode} dikonfirmasi!`,
      'Sedang Dilayani': `Booking ${shortCode} sedang dilayani!`,
      Selesai: `Booking ${shortCode} selesai & capster kembali Free!`,
      Batal: `Booking ${shortCode} dibatalkan.`
    };

    if (nextUiStatus === 'Batal' && String(booking.paymentStatus || '').toUpperCase() === 'PAID') {
      fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'BOOKING_REFUND_ALERT',
          bookingId: booking.id,
          customerName: booking.customerName || 'Pelanggan',
          barberName: barber?.name || booking.barberName || '',
          serviceName: booking.serviceName || '',
          date: booking.date || '',
          time: booking.time || '',
          amount: booking.price || 0
        })
      }).catch(() => {});
    }

    showToast(labelMap[nextUiStatus] || `Status booking ${shortCode} diperbarui.`);
  };

  // Filter antrean khusus capster ini
  const getCapsterActiveBookings = (memberId, memberName) => {
    if (!memberId && !memberName) return [];
    const activeStatuses = ['Menunggu', 'Terkonfirmasi', 'CONFIRMED', 'PENDING_PAYMENT', 'Tiba di Lokasi', 'ARRIVED'];
    return (barberBookings || []).filter((b) => {
      const matchId = b.capsterId && String(b.capsterId) === String(memberId);
      const matchName = b.capsterName && String(b.capsterName).toLowerCase() === String(memberName).toLowerCase();
      const isActive = activeStatuses.includes(b.status);
      return (matchId || matchName) && isActive;
    }).sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
  };

  // Cek jadwal terdekat untuk peringatan tamu walk-in
  const getNearestBookingWarning = (member) => {
    if (!member) return null;
    const activeBookings = getCapsterActiveBookings(member.id, member.name);
    if (activeBookings.length === 0) return null;

    const nearest = activeBookings[0];
    if (!nearest.time) return null;

    const now = new Date(nowTimestamp);
    const [hours, minutes] = nearest.time.split(':').map(Number);
    const bookingDate = new Date(nowTimestamp);
    bookingDate.setHours(hours || 0, minutes || 0, 0, 0);

    const diffMinutes = Math.round((bookingDate - now) / 60000);

    if (diffMinutes >= -15 && diffMinutes <= 45) {
      return {
        booking: nearest,
        diffMinutes,
        isUrgent: diffMinutes <= 20
      };
    }
    return {
      booking: nearest,
      diffMinutes,
      isUrgent: false
    };
  };

  const handleToggleCapsterStatus = async (member) => {
    const isCurrentlyCutting = String(member.status || 'AVAILABLE').toUpperCase() === 'CUTTING';

    if (isCurrentlyCutting) {
      // Selesaikan cukur
      setUpdatingCapsterId(member.id);

      // Jika terikat ke tiket booking online, update tiket jadi Selesai
      if (member.activeBookingId && member.activeBookingId !== 'WALK_IN') {
        try {
          await updateBookingStatus(member.activeBookingId, 'Selesai');
        } catch (err) {
          console.warn('Gagal update status booking selesai:', err);
        }
      }

      const teamMembers = (barber.teamMembers || []).map((teamMember) =>
        teamMember.id === member.id ? { 
          ...teamMember, 
          status: 'AVAILABLE',
          activeBookingId: null,
          activeCustomerName: null,
          cuttingStartedAt: null
        } : teamMember
      );

      const result = await updateBarber(barber.id, { teamMembers });
      setUpdatingCapsterId(null);
      showToast(result?.success
        ? `${member.name} telah selesai cukur dan kembali Free.`
        : `Gagal memperbarui status: ${result?.error || 'tidak dapat menyimpan perubahan'}`);
    } else {
      // Buka Modal Mulai Cukur Cerdas
      const capsterBookings = getCapsterActiveBookings(member.id, member.name);
      setStartCuttingModal({
        isOpen: true,
        member,
        selectedTarget: capsterBookings.length > 0 ? capsterBookings[0].id : 'WALK_IN'
      });
    }
  };

  const handleConfirmStartCutting = async () => {
    const { member, selectedTarget } = startCuttingModal;
    if (!member) return;

    setUpdatingCapsterId(member.id);

    let activeCustomerName = 'Pelanggan Walk-In';
    let activeBookingId = 'WALK_IN';

    if (selectedTarget && selectedTarget !== 'WALK_IN') {
      const targetBooking = (barberBookings || []).find((b) => String(b.id) === String(selectedTarget));
      if (targetBooking) {
        activeBookingId = targetBooking.id;
        activeCustomerName = targetBooking.customerName || 'Pelanggan Online';
        try {
          await updateBookingStatus(targetBooking.id, 'Sedang Dilayani');
        } catch (err) {
          console.warn('Gagal update status booking sedang dilayani:', err);
        }
      }
    }

    const teamMembers = (barber.teamMembers || []).map((teamMember) =>
      teamMember.id === member.id ? { 
        ...teamMember, 
        status: 'CUTTING',
        activeBookingId,
        activeCustomerName,
        cuttingStartedAt: new Date().toISOString()
      } : teamMember
    );

    const result = await updateBarber(barber.id, { teamMembers });
    setUpdatingCapsterId(null);
    setStartCuttingModal({ isOpen: false, member: null, selectedTarget: 'WALK_IN' });

    showToast(result?.success
      ? `${member.name} mulai mencukur (${activeCustomerName}).`
      : `Gagal memperbarui status: ${result?.error || 'terjadi kesalahan'}`
    );
  };

  // Mode & Feature Toggle helpers
  const handleToggleFeature = (featureKey) => {
    // Validasi hak akses paket langganan
    if (featureKey === 'team' && !isBarberPlan) {
      setIsUpgradeModalOpen(true);
      showToast('🔒 Fitur Tim Capster eksklusif untuk Paket Barber Studio (Rp 99K/bln)');
      return;
    }

    const currentFeatures = barber?.features || {
      booking: true,
      services: true,
      lookbook: true,
      team: false,
      location: true,
      tipping: true,
    };
    const updated = {
      ...currentFeatures,
      [featureKey]: !currentFeatures[featureKey]
    };
    updateBarber(barber.id, { features: updated });
    showToast(`Fitur ${featureKey} ${updated[featureKey] ? 'diaktifkan' : 'dinonaktifkan'}`);
  };

  // Bio Link full URL
  const publicUrl = `${window.location.origin}/${barber?.slug || barber?.id || ''}`;

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
      showToast('Link bio berhasil disalin ke clipboard!');
    }
  };

  // Profile Field updates
  const handleProfileFieldChange = (field, value) => {
    updateBarber(barber.id, { [field]: value });
  };

  // Local state for smooth slug / username editing (prevents UUID snapback when backspacing)
  const [slugInput, setSlugInput] = useState(barber?.slug || '');
  const [prevBarberSlug, setPrevBarberSlug] = useState(barber?.slug);
  const [slugStatus, setSlugStatus] = useState({ valid: true, msg: '' });

  if (barber?.slug !== undefined && barber?.slug !== prevBarberSlug) {
    setPrevBarberSlug(barber?.slug);
    setSlugInput(barber?.slug || '');
  }

  const handleSlugChange = (raw) => {
    const cleaned = raw.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-');
    setSlugInput(cleaned);

    if (cleaned.length < 3 && cleaned.length > 0) {
      setSlugStatus({ valid: false, msg: 'Minimal 3 karakter' });
    } else {
      setSlugStatus({ valid: true, msg: '' });
      handleProfileFieldChange('slug', cleaned);
    }
  };

  const handleSlugBlur = () => {
    let finalSlug = slugInput.trim().replace(/^-+|-+$/g, '');
    if (!finalSlug || finalSlug.length < 2) {
      finalSlug = (barber.name || 'barber').toLowerCase().replace(/[^a-z0-9]/g, '') || 'barber';
    }
    setSlugInput(finalSlug);
    setSlugStatus({ valid: true, msg: '' });
    if (finalSlug !== barber.slug) {
      handleProfileFieldChange('slug', finalSlug);
      showToast(`Username disimpan: ${appDomain}/${finalSlug}`);
    }
  };

  // ─── TIPPING CONFIG & SIMULATION HANDLERS ───
  const tippingConfig = barber?.tippingConfig || {
    title: 'Traktir Kopi Capster',
    message: 'Puas dengan hasil potongan? Beri sedikit apresiasi agar capster favoritmu makin semangat berkarya!',
    qrisImage: '',
    bankName: 'BCA / QRIS',
    accountNumber: '',
    accountHolder: '',
    thankYouMessage: 'Terima kasih banyak atas apresiasinya! Sehat dan sukses selalu.',
    presets: [
      { id: 'p1', amount: 5000, label: 'Kopi Tubruk', price: '5K', active: true },
      { id: 'p2', amount: 10000, label: 'Es Kopi Susu', price: '10K', active: true },
      { id: 'p3', amount: 20000, label: 'Roti & Kopi', price: '20K', active: true },
      { id: 'p4', amount: 35000, label: 'Paket Makan Siang', price: '35K', active: true },
      { id: 'p5', amount: 50000, label: 'Traktir Sultan', price: '50K', active: true },
      { id: 'p6', amount: 100000, label: 'Super Fan Cukur', price: '100K', active: false },
    ]
  };

  const handleTippingFieldChange = (field, value) => {
    updateBarberTippingConfig(barber.id, { [field]: value });
  };

  const handlePresetChange = (index, fieldOrUpdates, value) => {
    const current = tippingConfig.presets || [];
    const newPresets = current.map((p, i) => {
      if (i !== index) return p;
      if (typeof fieldOrUpdates === 'object' && fieldOrUpdates !== null) {
        return { ...p, ...fieldOrUpdates };
      }
      return { ...p, [fieldOrUpdates]: value };
    });
    updateBarberTippingConfig(barber.id, { presets: newPresets });
  };

  const handleTogglePreset = (index) => {
    const newPresets = [...(tippingConfig.presets || [])];
    const target = newPresets[index];
    const currentActive = target.active !== false;
    const validatedAmount = Math.max(2000, Number(target.amount) || 2000);
    newPresets[index] = { 
      ...target, 
      amount: validatedAmount,
      price: `${Math.round(validatedAmount / 1000)}K`,
      active: !currentActive 
    };
    updateBarberTippingConfig(barber.id, { presets: newPresets });
    showToast(newPresets[index].active ? `Paket ${newPresets[index].label || ''} diaktifkan!` : `Paket ${newPresets[index].label || ''} dinonaktifkan`);
  };

  const handleAddPreset = () => {
    const newPresets = [...(tippingConfig.presets || [])];
    const newId = `p-${newPresets.length + 1}-${barber?.id || 'preset'}`;
    newPresets.push({
      id: newId,
      amount: 2000,
      label: 'Tip Baru',
      price: '2K',
      active: true
    });
    updateBarberTippingConfig(barber.id, { presets: newPresets });
    showToast('Pilihan paket tip baru berhasil ditambahkan!');
  };

  const handleDeletePreset = (index) => {
    const newPresets = [...(tippingConfig.presets || [])];
    if (newPresets.length <= 1) {
      showToast('Minimal harus ada 1 pilihan paket tip');
      return;
    }
    const removed = newPresets.splice(index, 1);
    updateBarberTippingConfig(barber.id, { presets: newPresets });
    showToast(`Pilihan paket ${removed[0]?.label || ''} dihapus`);
  };

  // ─── WITHDRAWAL / PENCAIRAN SALDO STATE (DINAMIS DARI SUPERADMIN SETTINGS) ───
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const minWithdrawalLimit = React.useMemo(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).minWithdrawalAmount != null) {
        return Math.max(10000, Number(JSON.parse(saved).minWithdrawalAmount));
      }
    } catch {}
    return 50000;
  }, []);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [upgradeQrisData, setUpgradeQrisData] = useState(null);
  const [upgradeTargetPlan, setUpgradeTargetPlan] = useState(null);
  const [copiedUpgradeAmount, setCopiedUpgradeAmount] = useState(false);
  const [upgradeSuccess, setUpgradeSuccess] = useState(false);

  // ─── QR CODE PLACARD DOWNLOAD (PNG / JPG CROPPED) ───
  const qrPlacardRef = useRef(null);
  const [isDownloadingQr, setIsDownloadingQr] = useState(false);

  const handleDownloadQr = async (format = 'png') => {
    if (!qrPlacardRef.current) return;
    try {
      setIsDownloadingQr(true);
      const isJpg = format === 'jpeg' || format === 'jpg';
      const options = {
        quality: 0.98,
        pixelRatio: 3,
        cacheBust: true,
        backgroundColor: '#F7F6F2'
      };

      const dataUrl = isJpg
        ? await toJpeg(qrPlacardRef.current, options)
        : await toPng(qrPlacardRef.current, options);

      const fileName = `QR_Cetak_ECUKUR_${barber?.slug || 'studio'}.${isJpg ? 'jpg' : 'png'}`;
      const link = document.createElement('a');
      link.download = fileName;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to download QR code image:', err);
      window.print();
    } finally {
      setIsDownloadingQr(false);
    }
  };

  // ─── SUBSCRIPTION PLAN & QUOTA HELPERS ───
  const [selectedDurationMonths, setSelectedDurationMonths] = useState(3);
  const currentPlan = barber?.plan || 'free';
  const planExpiresAt = barber?.planExpiresAt ? new Date(barber.planExpiresAt) : null;
  const hasExpiryDate = Boolean(planExpiresAt && !isNaN(planExpiresAt.getTime()));

  // Sisa hari masa aktif
  const daysUntilExpiry = hasExpiryDate
    ? Math.ceil((planExpiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  // Status peringatan masa aktif
  const isPlanExpired = Boolean(currentPlan !== 'free' && hasExpiryDate && daysUntilExpiry <= 0);
  const isNearExpiry = Boolean(currentPlan !== 'free' && hasExpiryDate && daysUntilExpiry > 0 && daysUntilExpiry <= 7);

  // Status paket efektif
  const isFreePlan = currentPlan === 'free' || isPlanExpired;
  const isCapsterPlan = currentPlan === 'capster' && !isPlanExpired;
  const isBarberPlan = currentPlan === 'barber' && !isPlanExpired;

  const serviceCount = (barber?.services || []).length;
  const isServiceLimitReached = isFreePlan && serviceCount >= 5;

  const lookbookCount = (barber?.lookbook || []).length;
  const isLookbookLimitReached = isFreePlan && lookbookCount >= 10;

  // Auto-sinkronisasi mode profil jika akun adalah Barber Studio
  useEffect(() => {
    if (isBarberPlan && barber?.id && barber?.profileType !== 'barbershop') {
      updateBarber(barber.id, {
        profileType: 'barbershop',
        features: { ...(barber.features || {}), team: true, location: true }
      });
    }
  }, [isBarberPlan, barber?.id, barber?.profileType, barber?.features, updateBarber]);

  // Realtime Polling Status Pembayaran QRIS Upgrade Paket (Via Supabase)
  useEffect(() => {
    if (!upgradeQrisData?.referenceId || !upgradeTargetPlan) return;
    let isCancelled = false;

    const interval = setInterval(async () => {
      try {
        if (isSupabaseConfigured && supabase) {
          const { data } = await supabase
            .from('qris_payments')
            .select('status')
            .eq('reference_id', upgradeQrisData.referenceId)
            .maybeSingle();

          if (data?.status === 'PAID' && !isCancelled) {
            clearInterval(interval);
            setUpgradeSuccess(true);
            const duration = upgradeQrisData?.durationMonths || selectedDurationMonths || 1;
            const newExpiryIso = calculateNewExpiryDate(barber?.planExpiresAt, duration);
            const planNames = { capster: 'Paket Capster Pro', barber: 'Paket Barber Studio' };
            const planExtra = upgradeTargetPlan === 'barber'
              ? {
                  plan: 'barber',
                  profileType: 'barbershop',
                  planExpiresAt: newExpiryIso,
                  features: { ...(barber.features || {}), team: true, location: true, planExpiresAt: newExpiryIso }
                }
              : {
                  plan: 'capster',
                  profileType: 'barber',
                  planExpiresAt: newExpiryIso,
                  features: { ...(barber.features || {}), team: false, planExpiresAt: newExpiryIso }
                };

            await updateBarber(barber.id, planExtra);
            const expFormatted = new Date(newExpiryIso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
            showToast(`🎉 Pembayaran QRIS Dikonfirmasi! ${planNames[upgradeTargetPlan]} (${duration} Bulan) AKTIF s/d ${expFormatted}!`);

            setTimeout(() => {
              if (!isCancelled) {
                setUpgradeQrisData(null);
                setUpgradeTargetPlan(null);
                setUpgradeSuccess(false);
                setIsUpgradeModalOpen(false);
              }
            }, 2500);
          }
        }
      } catch {}
    }, 2500);

    return () => {
      isCancelled = true;
      clearInterval(interval);
    };
  }, [upgradeQrisData?.referenceId, upgradeQrisData?.durationMonths, upgradeTargetPlan, selectedDurationMonths, barber?.id, barber?.features, barber?.planExpiresAt, updateBarber]);

  const handleSwitchPlan = async (targetPlan, durationMonths = selectedDurationMonths) => {
    if (targetPlan === 'free') {
      try {
        updateBarber(barber.id, { plan: 'free', planExpiresAt: null });
        showToast('✓ Akun Anda telah beralih ke Paket Free');
        setIsUpgradeModalOpen(false);
        setUpgradeQrisData(null);
        setUpgradeTargetPlan(null);
      } catch {
        showToast('Gagal mengubah paket berlangganan');
      }
      return;
    }

    // Paket Berbayar dengan opsi multi-bulan & diskon
    const pricing = getPlanPrice(targetPlan, durationMonths);
    const basePrice = pricing.total;
    const planType = `PLAN_${targetPlan.toUpperCase()}_${durationMonths}M`;

    let paymentData = null;
    try {
      const qrisRes = await createQrisPayment({
        type: planType,
        amount: basePrice,
        barberId: barber.id,
        customerName: barber.name || 'Owner Barber',
        customerPhone: barber.phone || '',
        months: durationMonths
      });

      if (!qrisRes?.success || !qrisRes?.payment) {
        showToast(qrisRes?.message || qrisRes?.error || 'Tagihan QRIS paket gagal dibuat. Coba lagi sebentar.');
        return;
      }

      paymentData = {
        ...qrisRes.payment,
        durationMonths,
        qrisImageUrl: qrisRes.payment.qrisImageUrl || qrisRes.payment.qrImageUrl || getDynamicQrisImageUrl(qrisRes.payment.totalAmount || basePrice)
      };
    } catch (err) {
      showToast(err?.message || 'Gagal menghubungi server pembayaran QRIS. Coba lagi.');
      return;
    }

    setUpgradeTargetPlan(targetPlan);
    setUpgradeQrisData(paymentData);
    setUpgradeSuccess(false);

    const planLabel = `${isBarberPlan || isCapsterPlan ? 'Perpanjangan' : 'Aktivasi'} ${targetPlan === 'barber' ? 'Barber Studio' : 'Capster Pro'} (${durationMonths} Bulan)`;
    const paymentCtx = {
      type: planType,
      referenceId: paymentData.referenceId,
      barberId: barber.id,
      barberName: barber.name || 'Owner Barber',
      customerName: barber.name || 'Owner Barber',
      customerPhone: barber.phone || '',
      serviceName: planLabel,
      scheduleText: `Masa aktif +${durationMonths} bulan`,
      basePrice: paymentData.baseAmount || basePrice,
      uniqueCode: paymentData.uniqueCode,
      totalAmount: paymentData.totalAmount,
      qrisImageUrl: paymentData.qrisImageUrl,
      expiresAt: paymentData.expiresAt,
      createdAtIso: new Date().toISOString(),
      returnPath: '/barber/dashboard'
    };
    try {
      sessionStorage.setItem(`ecukur_payment_ctx_${paymentData.referenceId}`, JSON.stringify(paymentCtx));
    } catch {}
    setIsUpgradeModalOpen(false);
    setUpgradeQrisData(null);
    setUpgradeSuccess(false);
    navigate(`/pembayaran/${encodeURIComponent(paymentData.referenceId)}`, { state: { paymentCtx } });
  };

  const handleExportCSV = () => {
    if (!allCombinedTransactions || allCombinedTransactions.length === 0) {
      showToast('Belum ada data transaksi untuk diekspor');
      return;
    }

    const headers = ['ID Transaksi', 'Tanggal & Waktu', 'Sumber', 'Tipe', 'Metode Bayar', 'Deskripsi / Layanan', 'Nama Pelanggan', 'Nominal (Rp)', 'Status'];
    const rows = allCombinedTransactions.map(tx => [
      `"${tx.id}"`,
      `"${new Date(tx.date).toLocaleString('id-ID')}"`,
      `"${tx.source || 'Online'}"`,
      `"${tx.badge || tx.type}"`,
      `"${tx.paymentMethod || 'QRIS'}"`,
      `"${(tx.title || '').replace(/"/g, '""')}"`,
      `"${(tx.customerName || '').replace(/"/g, '""')}"`,
      Number(tx.amount || 0),
      `"${tx.status || 'Berhasil'}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `laporan_transaksi_${barber.slug || 'barber'}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('✓ Laporan keuangan berhasil diunduh (CSV)');
  };

  // ─── CETAK / SIMPAN LAPORAN PDF BERSIH (A4) ───
  const handleExportPDF = () => {
    const periodLabel = PERIOD_OPTIONS.find((p) => p.id === statsFilterPeriod)?.label || 'Semua Waktu';
    const escapeHtml = (val) =>
      String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const periodTransactions = [];
    statsPaidBookings.forEach((b) => {
      periodTransactions.push({
        date: b.createdAt || b.date,
        source: b.bookingSource === 'WALK_IN' ? 'Walk-In' : 'Online',
        method: b.paymentMethod === 'QRIS' ? 'QRIS' : 'Tunai',
        title: b.serviceName || 'Layanan Barbershop',
        capster: b.capsterName || b.barberName || '-',
        customer: b.customerName || 'Pelanggan',
        amount: Number(b.price) || 0
      });
    });
    statsTipsList.forEach((t) => {
      periodTransactions.push({
        date: t.date,
        source: 'Online',
        method: 'QRIS',
        title: `Tip Kopi: ${t.coffeeLabel || 'Traktir Kopi'}`,
        capster: '-',
        customer: t.customerName || 'Pelanggan Setia',
        amount: Number(t.amount) || 0
      });
    });
    periodTransactions.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

    if (periodTransactions.length === 0 && capsterPerformanceStats.length === 0) {
      showToast('Belum ada data transaksi pada periode ini untuk dicetak');
      return;
    }

    const printWin = window.open('', '_blank', 'width=960,height=800');
    if (!printWin) {
      showToast('Popup diblokir browser. Izinkan popup untuk mencetak PDF.');
      return;
    }

    const capsterSectionHtml = capsterPerformanceStats.length > 0
      ? `
        <h2 style="margin-top:22px;font-size:13px;color:#171717;border-bottom:1px solid #e5e5e5;padding-bottom:6px;">
          Rekap Kepala & Omset per Capster (${escapeHtml(periodLabel)})
        </h2>
        <table>
          <thead>
            <tr>
              <th>Nama Capster</th>
              <th style="text-align:center;">Online</th>
              <th style="text-align:center;">Walk-In</th>
              <th style="text-align:center;">Total Kepala</th>
              <th style="text-align:right;">Total Omset</th>
            </tr>
          </thead>
          <tbody>
            ${capsterPerformanceStats.map((c) => `
              <tr>
                <td><strong>${escapeHtml(c.name)}</strong></td>
                <td style="text-align:center;">${c.onlineHeads}</td>
                <td style="text-align:center;">${c.walkInHeads}</td>
                <td style="text-align:center;"><strong>${c.totalHeads} Kepala</strong></td>
                <td style="text-align:right;font-weight:700;">${escapeHtml(formatRupiah(c.revenue))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `
      : '';

    const txRowsHtml = periodTransactions.length > 0
      ? periodTransactions.map((tx) => `
          <tr>
            <td>${escapeHtml(new Date(tx.date).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }))}</td>
            <td>${escapeHtml(tx.source)}</td>
            <td>${escapeHtml(tx.method)}</td>
            <td>${escapeHtml(tx.title)}</td>
            <td>${escapeHtml(tx.capster)}</td>
            <td>${escapeHtml(tx.customer)}</td>
            <td style="text-align:right;font-weight:700;color:#285844;">${escapeHtml(formatRupiah(tx.amount))}</td>
          </tr>
        `).join('')
      : '<tr><td colspan="7" style="text-align:center;color:#737373;padding:16px;">Belum ada transaksi pada periode ini.</td></tr>';

    const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Laporan Keuangan - ${escapeHtml(barber?.name || 'E-KeCukur')}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
      color: #171717;
      background: #F2F4F7;
      margin: 0;
      padding: 14px;
      font-size: 11px;
      line-height: 1.45;
    }
    .pass-card {
      position: relative;
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 28px;
      padding: 24px 26px;
      box-shadow: 0 12px 30px -10px rgba(27, 67, 50, 0.10);
      overflow: hidden;
    }
    .watermark {
      position: absolute;
      top: -18px;
      right: -18px;
      width: 140px;
      height: 140px;
      border-radius: 999px;
      border: 18px solid rgba(27, 67, 50, 0.05);
      pointer-events: none;
    }
    .top-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      position: relative;
      z-index: 2;
    }
    .logo-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .logo-dot {
      width: 28px;
      height: 28px;
      border-radius: 999px;
      background: #111111;
      color: #ffffff;
      font-weight: 900;
      font-size: 14px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .logo-text {
      font-size: 17px;
      font-weight: 900;
      letter-spacing: -0.02em;
      color: #171717;
    }
    .status-pill {
      background: #E8F5E9;
      color: #1B4332;
      border: 1px solid #C8E6C9;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 10.5px;
      font-weight: 700;
    }
    .pass-title {
      font-size: 24px;
      font-weight: 900;
      color: #1B4332;
      letter-spacing: -0.02em;
      margin: 14px 0 3px 0;
    }
    .pass-sub {
      font-size: 11px;
      color: #6b7280;
      margin-bottom: 14px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .bento {
      background: #F8F9FA;
      border: 1px solid #eceef1;
      border-radius: 14px;
      padding: 10px 12px;
    }
    .kpi-label {
      font-size: 9.5px;
      color: #6b7280;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .kpi-val {
      font-size: 14px;
      font-weight: 900;
      color: #171717;
      margin-top: 4px;
    }
    .tear-line {
      position: relative;
      border-top: 2px dashed #e5e7eb;
      margin: 18px -26px;
    }
    .notch-left, .notch-right {
      position: absolute;
      top: -11px;
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: #F2F4F7;
      border: 1px solid #e5e7eb;
    }
    .notch-left { left: -12px; }
    .notch-right { right: -12px; }
    .summary-strip {
      background: #E8F5E9;
      border: 1px solid #C8E6C9;
      color: #1B4332;
      border-radius: 12px;
      padding: 8px 12px;
      font-size: 10.5px;
      font-weight: 600;
      margin-bottom: 14px;
    }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border-bottom: 1px solid #eef0f2; padding: 7px 8px; text-align: left; font-size: 10.5px; }
    th {
      background: #F8F9FA;
      font-weight: 700;
      color: #1B4332;
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.03em;
    }
    .footer-note { margin-top: 16px; font-size: 10px; color: #737373; text-align: center; }
  </style>
</head>
<body>
  <div class="pass-card">
    <div class="watermark"></div>
    <div class="top-row">
      <div class="logo-wrap">
        <span class="logo-dot">e</span>
        <span class="logo-text">e cukur</span>
      </div>
      <span class="status-pill">Periode: ${escapeHtml(periodLabel)}</span>
    </div>

    <div class="pass-title">Laporan Keuangan</div>
    <div class="pass-sub">
      <strong>${escapeHtml(barber?.name || 'Barbershop E-KeCukur')}</strong>
      ${barber?.locationCity ? ' • ' + escapeHtml(barber.locationCity) : ''}
      ${barber?.address ? ' • ' + escapeHtml(barber.address) : ''}
      &nbsp;|&nbsp; Dicetak: ${escapeHtml(new Date().toLocaleString('id-ID'))}
    </div>

    <div class="grid">
      <div class="bento">
        <div class="kpi-label">Total Omset Bisnis</div>
        <div class="kpi-val" style="color:#1B4332;">${escapeHtml(formatRupiah(statsCombinedRevenue))}</div>
      </div>
      <div class="bento">
        <div class="kpi-label">Omset QRIS</div>
        <div class="kpi-val">${escapeHtml(formatRupiah(statsQrisRevenue))}</div>
      </div>
      <div class="bento">
        <div class="kpi-label">Tunai di Tempat</div>
        <div class="kpi-val">${escapeHtml(formatRupiah(statsCashRevenue))}</div>
      </div>
      <div class="bento">
        <div class="kpi-label">Tip (${statsTipsList.length}x)</div>
        <div class="kpi-val">${escapeHtml(formatRupiah(statsTipRevenue))}</div>
      </div>
    </div>

    <div class="summary-strip">
      Total Transaksi Layanan: <strong>${statsPaidBookings.length}</strong> (${statsOnlineCount} Online • ${statsWalkInCount} Walk-In) &nbsp;|&nbsp;
      Saldo QRIS Siap Ditarik Saat Ini: <strong>${escapeHtml(formatRupiah(availableBalance))}</strong>
    </div>

    <div class="tear-line">
      <div class="notch-left"></div>
      <div class="notch-right"></div>
    </div>

    ${capsterSectionHtml}

    <h2 style="margin-top:18px;font-size:12.5px;color:#1B4332;border-bottom:1px solid #e5e7eb;padding-bottom:6px;">
      Rincian Transaksi (${periodTransactions.length} Data)
    </h2>
    <table>
      <thead>
        <tr>
          <th>Waktu</th>
          <th>Sumber</th>
          <th>Metode</th>
          <th>Layanan</th>
          <th>Capster</th>
          <th>Pelanggan</th>
          <th style="text-align:right;">Nominal</th>
        </tr>
      </thead>
      <tbody>
        ${txRowsHtml}
      </tbody>
    </table>

    <div class="footer-note">
      Laporan resmi dibuat otomatis oleh sistem E-KeCukur • Gunakan opsi "Simpan sebagai PDF / Save as PDF" pada dialog cetak.
    </div>
  </div>
</body>
</html>`;

    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  };

  // Cetak QR Meja khusus area placard (tanpa mencetak sidebar/preview dashboard)
  const handlePrintQrPlacard = async () => {
    if (!qrPlacardRef.current) {
      window.print();
      return;
    }
    try {
      const dataUrl = await toPng(qrPlacardRef.current, {
        pixelRatio: 3,
        cacheBust: true,
        backgroundColor: '#F7F6F2'
      });
      const printWin = window.open('', '_blank', 'width=640,height=760');
      if (!printWin) {
        window.print();
        return;
      }
      printWin.document.open();
      printWin.document.write(`<!doctype html><html><head><title>QR Meja - ${barber?.name || 'E-KeCukur'}</title><style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff;}img{max-width:420px;width:100%;height:auto;}</style></head><body><img src="${dataUrl}" /></body></html>`);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
      }, 250);
    } catch {
      window.print();
    }
  };
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawBank, setWithdrawBank] = useState(barber?.payoutAccount?.bankName || 'BCA');
  const [withdrawAccNumber, setWithdrawAccNumber] = useState(barber?.payoutAccount?.accountNumber || '');
  const [withdrawAccHolder, setWithdrawAccHolder] = useState(barber?.payoutAccount?.accountHolder || barber?.name || '');
  const handleOpenWithdrawModal = () => {
    setWithdrawBank(barber?.payoutAccount?.bankName || 'BCA');
    setWithdrawAccNumber(barber?.payoutAccount?.accountNumber || '');
    setWithdrawAccHolder(barber?.payoutAccount?.accountHolder || barber?.name || '');
    setWithdrawAmount('');
    setIsWithdrawModalOpen(true);
  };

  const handleSavePayoutAccount = (e) => {
    e?.preventDefault?.();
    if (!withdrawAccNumber.trim() || !withdrawAccHolder.trim()) {
      showToast('Harap lengkapi nomor rekening dan nama pemilik');
      return;
    }
    updateBarber(barber.id, {
      payoutAccount: {
        bankName: withdrawBank,
        accountNumber: withdrawAccNumber.trim(),
        accountHolder: withdrawAccHolder.trim()
      }
    });
    showToast('Rekening pencairan berhasil disimpan!');
  };

  const handleSubmitWithdraw = (e) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (isNaN(amt) || amt < minWithdrawalLimit) {
      showToast(`Minimal penarikan saldo adalah ${formatRupiah(minWithdrawalLimit)}`);
      return;
    }
    if (amt > availableBalance) {
      showToast(`Saldo tidak mencukupi (Saldo siap ditarik: ${formatRupiah(availableBalance)})`);
      return;
    }
    if (!withdrawAccNumber.trim() || !withdrawAccHolder.trim()) {
      showToast('Harap lengkapi nomor rekening dan nama pemilik rekening tujuan');
      return;
    }

    const res = requestBarberWithdrawal(barber.id, {
      amount: amt,
      maxAvailable: availableBalance,
      bankName: withdrawBank,
      accountNumber: withdrawAccNumber.trim(),
      accountHolder: withdrawAccHolder.trim()
    });

    if (res.success) {
      showToast(res.message);
      setIsWithdrawModalOpen(false);
      setWithdrawAmount('');
    } else {
      showToast(res.message);
    }
  };

  // ─── PHOTO UPLOAD (KOMPRESI OTOMATIS KE SUPABASE STORAGE / BASE64 FALLBACK) ───
  const handlePhotoUpload = async (file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/') && !file.name?.match(/\.(jpe?g|png|webp|gif|bmp)$/i)) {
      showToast('Harap pilih file gambar (JPG, PNG, atau WebP)');
      return;
    }
    setIsUploadingPhoto(true);
    const res = await uploadBarberPhoto(barber.id, file);
    setIsUploadingPhoto(false);
    if (res.success) {
      if (res.stats) {
        setProfileStats(res.stats);
        showToast(`Foto profil dikompres: ${res.stats.originalFormatted} → ${res.stats.compressedFormatted} (hemat ${res.stats.savedPercent}%)`);
      } else {
        showToast(
          res.source === 'supabase_storage' 
            ? 'Foto berhasil diupload!' 
            : 'Foto profil berhasil diperbarui & disimpan!'
        );
      }
    } else {
      showToast(`Gagal mengupload foto: ${res.error || 'Terjadi kesalahan'}`);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      handlePhotoUpload(file);
    }
  };

  const handleDropPhoto = (e) => {
    e.preventDefault();
    setIsDraggingPhoto(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handlePhotoUpload(file);
    }
  };

  // ─── BANNER HEADER FILE SELECT & IMMEDIATE LIVE PREVIEW ───
  const handleBannerFileSelect = async (file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/') && !file.name?.match(/\.(jpe?g|png|webp|gif|bmp)$/i)) {
      showToast('Harap pilih file gambar (JPG, PNG, atau WebP)');
      return;
    }

    try {
      setIsCompressingBanner(true);
      const compressed = await compressImage(file, {
        maxDimension: 1200,
        quality: 0.82,
        cropSquare: false,
        format: 'image/jpeg'
      });

      setPendingBannerFile(file);
      setPendingBannerPreview(compressed.dataUrl);
      setBannerStats(compressed);
      setIsCompressingBanner(false);
      showToast('📸 Foto banner dimuat! Cek pratinjau di layar HP lalu klik "Simpan Banner"');
    } catch (err) {
      setIsCompressingBanner(false);
      showToast('Gagal memproses gambar banner');
      console.error(err);
    }
  };

  // ─── SIMPAN BANNER KE SUPABASE STORAGE & DATABASE ───
  const handleSaveBanner = async () => {
    if (!pendingBannerFile && !pendingBannerPreview) {
      showToast('Pilih foto banner terlebih dahulu');
      return;
    }

    setIsSavingBanner(true);
    try {
      if (pendingBannerFile) {
        const res = await uploadBarberBanner(barber.id, pendingBannerFile);
        if (res.success) {
          setPendingBannerFile(null);
          setPendingBannerPreview(null);
          if (res.stats) setBannerStats(res.stats);
          showToast('✓ Banner berhasil disimpan & aktif di halaman preview!');
        } else {
          showToast(`Gagal menyimpan banner: ${res.error || 'Terjadi kesalahan'}`);
        }
      } else if (pendingBannerPreview) {
        await updateBarber(barber.id, { bannerImage: pendingBannerPreview });
        setPendingBannerPreview(null);
        showToast('✓ Banner berhasil disimpan & aktif di halaman preview!');
      }
    } catch {
      showToast('Terjadi kesalahan saat menyimpan banner');
    } finally {
      setIsSavingBanner(false);
    }
  };

  const handleCancelPendingBanner = () => {
    setPendingBannerFile(null);
    setPendingBannerPreview(null);
    setBannerStats(null);
    showToast('Perubahan banner dibatalkan');
  };

  const handleDeleteBanner = async () => {
    setPendingBannerFile(null);
    setPendingBannerPreview(null);
    setBannerStats(null);
    await updateBarber(barber.id, { bannerImage: '' });
    showToast('Banner berhasil dihapus');
  };

  // ─── LOOKBOOK / PORTOFOLIO FILE COMPRESSION & SELECTION ───
  const handleLookbookFileSelect = async (file) => {
    if (!file) return;
    if (isLookbookLimitReached) {
      setIsUpgradeModalOpen(true);
      showToast('Batas kuota 10 foto portofolio untuk Paket Free telah tercapai. Upgrade ke Capster untuk unlimited!');
      return;
    }
    if (!file.type?.startsWith('image/') && !file.name?.match(/\.(jpe?g|png|webp|gif|bmp)$/i)) {
      showToast('Harap pilih file gambar yang valid');
      return;
    }

    try {
      setIsCompressingLookbook(true);
      // Kompres otomatis foto portofolio (pertahankan rasio aspek potret/lanskap, max 1080px, quality 0.82)
      const compressed = await compressImage(file, {
        maxDimension: 1080,
        quality: 0.82,
        cropSquare: false,
        format: 'image/jpeg'
      });

      setLookbookFile(file);
      setNewLookbookImg(compressed.dataUrl);
      setLookbookCompressionStats(compressed);
      setIsCompressingLookbook(false);
    } catch (err) {
      setIsCompressingLookbook(false);
      showToast('Gagal memproses foto gambar');
      console.error(err);
    }
  };

  // ─── TEAM MEMBER PHOTO COMPRESSION & SELECTION ───
  const handleTeamPhotoSelect = async (file) => {
    if (!file) return;
    try {
      setIsCompressingTeamPhoto(true);
      const compressed = await compressImage(file, {
        maxDimension: 500,
        quality: 0.82,
        cropSquare: true,
        format: 'image/jpeg'
      });
      setNewTeamPhoto(compressed.dataUrl);
      setTeamPhotoStats(compressed);
      setIsCompressingTeamPhoto(false);
    } catch {
      setIsCompressingTeamPhoto(false);
      showToast('Gagal memproses foto capster');
    }
  };

  // Service Handlers
  const handleOpenAddService = () => {
    if (isServiceLimitReached) {
      setIsUpgradeModalOpen(true);
      showToast('Batas kuota 5 layanan untuk Paket Free telah tercapai. Upgrade ke Capster untuk unlimited!');
      return;
    }
    setEditingServiceId(null);
    setNewServiceName('');
    setNewServicePrice('');
    setNewServiceDuration('45m');
    setNewServiceTag('Best Seller');
    setNewServiceDesc('');
    setNewServiceMode('studio');
    setIsAddServiceOpen(true);
  };

  const handleOpenEditService = (srv) => {
    setEditingServiceId(srv.id);
    setNewServiceName(srv.name);
    setNewServicePrice(srv.price.toString());
    setNewServiceDuration(srv.duration || '45m');
    setNewServiceTag(srv.tag || 'Favorit');
    setNewServiceDesc(srv.desc || '');
    setNewServiceMode(normalizeServiceMode(srv.serviceMode));
    setIsAddServiceOpen(true);
  };

  const handleSaveService = (e) => {
    e.preventDefault();
    if (!newServiceName.trim()) return;

    const numericPrice = parseInt(newServicePrice.replace(/\D/g, ''), 10) || 0;
    const normalizedMode = normalizeServiceMode(newServiceMode);

    if (editingServiceId) {
      updateBarberService(barber.id, editingServiceId, {
        name: newServiceName.trim(),
        price: numericPrice,
        duration: newServiceDuration,
        tag: newServiceTag,
        desc: newServiceDesc.trim(),
        serviceMode: normalizedMode
      });
      showToast('Layanan berhasil diperbarui');
    } else {
      addBarberService(barber.id, {
        name: newServiceName.trim(),
        price: numericPrice,
        duration: newServiceDuration,
        tag: newServiceTag,
        desc: newServiceDesc.trim(),
        serviceMode: normalizedMode,
        active: true
      });
      showToast('Layanan baru ditambahkan ke Bio Link');
    }

    setIsAddServiceOpen(false);
  };

  // Lookbook / Feed Post Handlers
  const handleSaveLookbook = async (e) => {
    e.preventDefault();
    if (!newLookbookImg.trim()) {
      showToast('Harap pilih foto terlebih dahulu');
      return;
    }

    const postCaption = newLookbookTitle.trim() || 'Momen Baru ✨';
    const cleanTag = (newLookbookTag.trim() || 'Feed').replace(/^#+/, '');

    if (lookbookFile && uploadBarberPortfolioPhoto) {
      setIsUploadingPhoto(true);
      const res = await uploadBarberPortfolioPhoto(barber.id, lookbookFile, {
        title: postCaption,
        tag: cleanTag
      });
      setIsUploadingPhoto(false);

      if (res.success) {
        const stats = res.stats || lookbookCompressionStats;
        const savingsMsg = stats ? ` (${stats.originalFormatted} → ${stats.compressedFormatted}, hemat ${stats.savedPercent}%)` : '';
        showToast(`Postingan feed berhasil dibagikan${savingsMsg}!`);
      } else {
        addBarberLookbook(barber.id, {
          title: postCaption,
          img: newLookbookImg.trim(),
          tag: cleanTag
        });
        showToast('Postingan feed berhasil dibagikan');
      }
    } else {
      addBarberLookbook(barber.id, {
        title: postCaption,
        img: newLookbookImg.trim(),
        tag: cleanTag
      });
      showToast('Postingan feed berhasil dibagikan');
    }

    setIsAddLookbookOpen(false);
    setNewLookbookTitle('');
    setNewLookbookImg('');
    setNewLookbookTag('Daily Vibe');
    setLookbookFile(null);
    setLookbookCompressionStats(null);
  };

  // Custom Link Handlers
  const handleSaveCustomLink = (e) => {
    e.preventDefault();
    if (!newLinkTitle.trim() || !newLinkUrl.trim()) return;

    addBarberCustomLink(barber.id, {
      title: newLinkTitle.trim(),
      url: newLinkUrl.trim().startsWith('http') ? newLinkUrl.trim() : `https://${newLinkUrl.trim()}`
    });

    setIsAddLinkOpen(false);
    setNewLinkTitle('');
    setNewLinkUrl('');
    showToast('Tautan kustom berhasil dipasang');
  };

  // Formatting currency
  const formatRupiah = (val) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val);
  };

  const formatLedgerDate = (val) => {
    if (!val) return '-';
    const d = new Date(val);
    return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (!barber) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-3xl border border-neutral-200 text-center max-w-sm w-full shadow-lg">
          <Scissors className="w-10 h-10 text-[#285844] mx-auto mb-3 animate-bounce" />
          <h2 className="font-display font-extrabold text-lg text-[#171717]">Memuat Data ...</h2>
          <p className="text-xs text-neutral-500 mt-1 mb-5">Menghubungkan ...</p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full py-2.5 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Masuk / Ganti Akun
          </button>
        </div>
      </div>
    );
  }

  // Live preview barber with pending banner if available
  const previewBarber = barber ? {
    ...barber,
    bannerImage: pendingBannerPreview !== null ? pendingBannerPreview : (barber.bannerImage || '')
  } : null;

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#171717] font-sans selection:bg-[#285844] selection:text-white pb-24 lg:pb-0 lg:h-screen lg:overflow-hidden flex flex-col">
      
      {/* Toast alert */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-[#171717] text-white px-5 py-2.5 text-xs font-semibold rounded-full shadow-2xl flex items-center gap-2 border border-neutral-700"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ TOP NAVBAR: STUDIO COMMAND BAR ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ TOP NAVBAR: SLEEK CREATOR STUDIO ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <header className="shrink-0 z-40 bg-white/95 backdrop-blur-md border-b border-neutral-200 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-1.5 overflow-x-hidden">
        
        {/* Brand & Barber Name */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <Link to="/" className="flex items-center shrink-0 group py-0.5" title="Beranda E Cukur">
            <div className="sm:hidden">
              <Logo variant="mark" size="sm" />
            </div>
            <div className="hidden sm:block">
              <Logo variant="compact" size="sm" />
            </div>
          </Link>

          <span className="text-neutral-300 shrink-0 text-xs">/</span>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="font-bold text-xs text-[#171717] truncate max-w-[85px] xs:max-w-[120px] sm:max-w-[180px] whitespace-nowrap">
              {barber.name}
            </span>
            <span className="text-neutral-400 font-mono text-[11px] hidden md:inline truncate">
              ({barber.handle ? barber.handle.replace(/\.ecukur$/, '') : `@${barber.slug}`})
            </span>
          </div>
        </div>

        {/* Action Controls & Bio Link Quick Access */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Quick Bio URL copy */}
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-mono">
            <span className="text-neutral-500">{appDomain}/<strong>{barber.slug || barber.id}</strong></span>
            <button 
              onClick={handleCopyLink} 
              className="text-neutral-500 hover:text-[#171717] p-0.5 transition-colors cursor-pointer"
              title="Salin Link Bio"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Chat Konsultasi */}
          <button
            type="button"
            onClick={() => navigate('/barber/messages')}
            className="relative hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#285844] hover:bg-emerald-50 border border-emerald-200 transition-colors whitespace-nowrap shrink-0"
            title="Buka percakapan konsultasi"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Pesan</span>
            {unreadChatCount > 0 && (
              <span
                className="absolute -top-2 -right-2 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm"
                aria-label={`${unreadChatCount} pesan belum dibaca`}
              >
                {unreadChatCount > 99 ? '99+' : unreadChatCount}
              </span>
            )}
          </button>

          {/* Open Public Bio (di layar desktop/tablet) */}
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-neutral-700 hover:text-black border border-neutral-200 hover:border-neutral-300 transition-colors whitespace-nowrap shrink-0"
            title="Buka Link Bio di Tab Baru"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0 text-neutral-500" />
            <span>Buka Link Bio</span>
          </a>

          {/* Plan Badge & Upgrade Trigger */}
          <button
            type="button"
            onClick={() => setIsUpgradeModalOpen(true)}
            className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer shrink-0 shadow-2xs ${
              isPlanExpired
                ? 'bg-red-50 text-red-700 border border-red-300 hover:bg-red-100'
                : isNearExpiry
                  ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 animate-pulse'
                  : isBarberPlan
                    ? 'bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100'
                    : isCapsterPlan
                      ? 'bg-emerald-50 text-emerald-900 border border-emerald-300 hover:bg-emerald-100'
                      : 'bg-neutral-100 text-neutral-700 border border-neutral-200 hover:bg-neutral-200'
            }`}
            title="Kelola Paket Berlangganan"
          >
            {isPlanExpired ? (
              <>
                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                <span>{currentPlan === 'barber' ? 'Studio' : 'Pro'} (Habis)</span>
              </>
            ) : isBarberPlan ? (
              <>
                <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="hidden sm:inline">Barber Studio</span>
                <span className="sm:hidden">Studio</span>
                {daysUntilExpiry !== null && (
                  <span className={`text-[10px] font-mono font-normal ml-0.5 ${isNearExpiry ? 'text-amber-800 font-bold' : 'text-neutral-500'}`}>
                    ({daysUntilExpiry} hr)
                  </span>
                )}
              </>
            ) : isCapsterPlan ? (
              <>
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="hidden sm:inline">Capster Pro</span>
                <span className="sm:hidden">Pro</span>
                {daysUntilExpiry !== null && (
                  <span className={`text-[10px] font-mono font-normal ml-0.5 ${isNearExpiry ? 'text-emerald-800 font-bold' : 'text-neutral-500'}`}>
                    ({daysUntilExpiry} hr)
                  </span>
                )}
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-neutral-400 shrink-0" />
                <span>Free</span>
                <span className="text-[10px] bg-[#285844] text-white px-1.5 py-0.2 rounded font-semibold hidden xs:inline">Upgrade</span>
              </>
            )}
          </button>

          {/* Mobile Preview Button Toggle */}
          <button
            onClick={() => setShowMobilePreview(!showMobilePreview)}
            className="lg:hidden flex items-center gap-1 px-2 sm:px-2.5 py-1.5 bg-[#171717] text-white rounded-lg text-[11px] sm:text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 active:scale-95 transition-transform"
            title="Lihat Pratinjau Tampilan HP"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>Preview</span>
          </button>

          {/* Logout */}
          <button 
            type="button"
            onClick={async () => {
              await signOutUser();
              showToast('Berhasil keluar dari akun');
              navigate('/login');
            }} 
            className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 text-neutral-400 hover:text-red-600 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
            title="Keluar dari Akun"
            aria-label="Logout"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MAIN WORKSPACE (SPLIT VIEW) ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-6 lg:py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start lg:overflow-hidden">
        
        {/* ─── LEFT COLUMN: STUDIO CONFIG TABS & EDITOR (8 COLS, INDEPENDENT SCROLL) ─── */}
        <div className="lg:col-span-8 space-y-6 lg:h-full lg:overflow-y-auto lg:pr-3 lg:pb-16 custom-scrollbar">

          {/* Alert Masa Aktif Langganan (Habis / Menjelang Habis) */}
          {isPlanExpired ? (
            <div className="p-4 rounded-2xl bg-red-50 border-2 border-red-300 text-red-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display font-bold text-xs sm:text-sm text-red-950">
                    Masa Langganan {currentPlan === 'barber' ? 'Barber Studio' : 'Capster Pro'} Telah Berakhir
                  </div>
                  <div className="text-[11px] text-red-800 mt-0.5 leading-relaxed">
                    Fitur studio & kuota foto dialihkan sementara ke mode <strong>Free</strong>. Seluruh portofolio & riwayat layanan Anda tetap aman.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUpgradeModalOpen(true)}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs shrink-0 cursor-pointer active:scale-95 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Perpanjang Paket</span>
              </button>
            </div>
          ) : isNearExpiry ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <AlertTriangle className="w-5 h-5 text-amber-100" />
                </div>
                <div>
                  <div className="font-display font-bold text-xs sm:text-sm text-amber-950">
                    Masa Aktif {isBarberPlan ? 'Barber Studio' : 'Capster Pro'} Tersisa {daysUntilExpiry} Hari Lagi!
                  </div>
                  <div className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                    Langganan berakhir pada {planExpiresAt ? planExpiresAt.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : 'segera'}. Dapatkan potongan hemat hingga Rp 120.000 untuk perpanjangan langsung.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUpgradeModalOpen(true)}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs shrink-0 cursor-pointer active:scale-95 flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5 text-amber-100" />
                <span>Perpanjang Sekarang</span>
              </button>
            </div>
          ) : null}

          {/* Category Tabs: Sleek Segmented Controller */}
          <div className="bg-white rounded-xl border border-neutral-200/90 shadow-2xs p-1 flex items-center gap-1 overflow-x-auto hide-scrollbar no-scrollbar touch-pan-x">
            {[
              { id: 'mode', label: 'Mode & Fitur', icon: Sliders },
              { id: 'profile', label: 'Profil & Bio', icon: User },
              { id: 'services', label: 'Menu Layanan', icon: Scissors, show: barber.features?.services !== false },
              { id: 'team', label: 'Tim Capster', icon: Users, show: barber.features?.team === true, badge: (barber.teamMembers || []).length },
              { id: 'bookings', label: 'Reservasi', icon: Calendar, badge: barberBookings.filter(b => isBookingVisibleInDashboard(b) && ['Terkonfirmasi', 'Tiba di Lokasi', 'Sedang Dilayani'].includes(b.status)).length || null, show: barber.features?.booking !== false },
              { id: 'tipping', label: 'Tip', icon: Coffee, show: barber.features?.tipping !== false, badge: (recentTipsCount || 0) + (latestPendingWd || latestRejectedWd || latestCompletedWd ? 1 : 0) || null },
              { id: 'lookbook', label: 'Portofolio', icon: Eye, show: barber.features?.lookbook !== false },
              { id: 'links', label: 'Tautan', icon: Globe },
              { id: 'design', label: 'Tema', icon: Palette },
              { id: 'stats', label: 'Statistik', icon: BarChart2 },
              { id: 'qrcode', label: 'QR Code', icon: QrCode },
            ].filter(tab => tab.show !== false).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                    isActive 
                      ? 'bg-[#171717] text-white shadow-2xs' 
                      : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[10px] font-bold">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* ══════════════════════════════════════════ */}
          {/* TAB 0: MODE & FITUR MODULAR               */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'mode' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              {/* Preset Cards */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-4">
                <div>
                  <h2 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#285844]" />
                    <span>Mode Penggunaan Akun</span>
                  </h2>
                  <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
                    Tidak ada batasan akun kaku. Pilih preset cepat di bawah atau aktifkan/nonaktifkan modul apa pun secara bebas sesuai kebutuhan.
                  </p>
                </div>

                {isFreePlan ? (
                  <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-[#285844]/5 via-[#F7F6F2] to-[#285844]/10 border border-[#285844]/20 space-y-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#285844] text-white flex items-center justify-center shadow-xs shrink-0">
                          <Crown className="w-5 h-5 text-amber-300" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#171717]">
                              Buka Mode Khusus Bisnismu
                            </h3>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                              Eksklusif Pro & Studio
                            </span>
                          </div>
                          <p className="text-xs text-neutral-500 mt-0.5">
                            Saat ini akunmu menggunakan Paket Free. Tingkatkan paket untuk memilih preset khusus usahamu.
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="px-4 py-2 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-bold transition-all shadow-2xs hover:shadow-xs active:scale-95 flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        <span>Pilih Paket & Upgrade</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div 
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="p-4 rounded-xl bg-white border border-neutral-200/90 hover:border-[#285844]/60 transition-all cursor-pointer group shadow-2xs flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-2xl">💈</span>
                            <span className="text-[10px] font-bold text-[#285844] bg-[#D9E5DC]/60 px-2.5 py-0.5 rounded-full">
                              Paket Capster (Rp 49K)
                            </span>
                          </div>
                          <h4 className="font-bold text-xs text-[#171717] group-hover:text-[#285844] transition-colors">
                            Mode Capster Mandiri
                          </h4>
                          <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                            Khusus tukang cukur perorangan & freelance. Portofolio tanpa batas, tip sawer kopi digital, dan bio link personal.
                          </p>
                        </div>
                        <span className="text-[10.5px] font-bold text-[#285844] mt-3 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Aktifkan Mode Capster →
                        </span>
                      </div>

                      <div 
                        onClick={() => setIsUpgradeModalOpen(true)}
                        className="p-4 rounded-xl bg-white border border-neutral-200/90 hover:border-[#285844]/60 transition-all cursor-pointer group shadow-2xs flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-2xl">🏢</span>
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-200 px-2.5 py-0.5 rounded-full">
                              Paket Barber Studio (Rp 99K)
                            </span>
                          </div>
                          <h4 className="font-bold text-xs text-[#171717] group-hover:text-[#285844] transition-colors">
                            Mode Barbershop & Studio
                          </h4>
                          <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                            Khusus barbershop & studio pangkas. Manajemen tim multi-capster, jam toko, lokasi fisik Google Maps, dan branding resmi.
                          </p>
                        </div>
                        <span className="text-[10.5px] font-bold text-amber-700 mt-3 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                          Aktifkan Mode Barbershop →
                        </span>
                      </div>
                    </div>
                  </div>
                ) : isBarberPlan ? (
                  /* KELAS 1: PAKET BARBER STUDIO - Khusus Barbershop & Studio dengan tim (Mode Capster dihilangkan) */
                  <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-amber-500/10 via-amber-50/40 to-[#285844]/5 border-2 border-amber-500/30 space-y-4 shadow-2xs">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center shadow-md shadow-amber-600/20 shrink-0">
                          <Crown className="w-6 h-6 text-amber-100" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display font-black text-sm sm:text-base text-amber-950">
                              Mode Barbershop &amp; Studio
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold tracking-wide uppercase shadow-2xs">
                              Paket Barber Studio Aktif
                            </span>
                          </div>
                          <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                            Akun Anda aktif penuh di <strong>Mode Barbershop &amp; Studio</strong>. Dilengkapi sistem manajemen tim multi-capster, pemesanan capster langsung oleh pelanggan, jam operasional studio, dan peta lokasi Google Maps.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-amber-200/60">
                      <div className="p-2.5 rounded-xl bg-white/80 border border-amber-200/50 text-[11px] font-semibold text-amber-900 flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Tim Multi-Capster</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white/80 border border-amber-200/50 text-[11px] font-semibold text-amber-900 flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Pilih Capster Booking</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white/80 border border-amber-200/50 text-[11px] font-semibold text-amber-900 flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Jam Operasional &amp; Maps</span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white/80 border border-amber-200/50 text-[11px] font-semibold text-amber-900 flex items-center gap-2">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Unlimited Foto &amp; Tarif</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* KELAS 2: PAKET CAPSTER PRO - Mode Capster Mandiri & Upgrade CTA ke Barber Studio */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                    {/* Preset Aktif: Capster Mandiri */}
                    <div className="p-4 rounded-xl border-2 border-[#285844] bg-[#D9E5DC]/25 shadow-xs flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-2xl">💈</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#285844] text-white text-[10px] font-bold">
                            Aktif • Paket Capster Pro
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-[#171717]">Mode Capster Mandiri</h3>
                        <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed">
                          Dirancang khusus untuk personal branding capster profesional &amp; freelance. Portofolio tanpa batas, menu tarif lengkap, dan tip sawer kopi QRIS.
                        </p>
                      </div>
                      <span className="text-[10px] font-mono font-semibold text-[#285844] mt-3 block">
                        ✓ Fokus Solo &amp; Freelance
                      </span>
                    </div>

                    {/* Upsell Card: Upgrade ke Barber Studio */}
                    <div 
                      onClick={() => setIsUpgradeModalOpen(true)}
                      className="p-4 rounded-xl border-2 border-dashed border-amber-300 hover:border-amber-500 bg-amber-50/50 transition-all cursor-pointer flex flex-col justify-between group"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-2xl">🏢</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[9.5px] font-bold group-hover:bg-amber-500 group-hover:text-white transition-colors">
                            Upgrade Tersedia
                          </span>
                        </div>
                        <h3 className="font-display font-bold text-sm text-amber-950 flex items-center gap-1.5">
                          <span>Buka Mode Barbershop &amp; Studio</span>
                          <Crown className="w-3.5 h-3.5 text-amber-600" />
                        </h3>
                        <p className="text-[11px] text-neutral-600 mt-1 leading-relaxed">
                          Punya tempat usaha atau rekan pangkas? Upgrade ke Paket Barber Studio untuk mengaktifkan manajemen tim multi-capster &amp; peta lokasi Google Maps.
                        </p>
                      </div>
                      <span className="text-[10.5px] font-bold text-amber-800 mt-3 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                        Upgrade ke Barber Studio (Rp 99K) →
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Modular Feature Toggles */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#171717]">Saklar Fitur Bebas (On / Off)</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">Nyalakan atau matikan modul kapan saja. Perubahan langsung terlihat di preview HP secara realtime.</p>
                  </div>
                </div>

                <div className="divide-y divide-neutral-100">
                  {[
                    {
                      key: 'booking',
                      name: 'Sistem Booking Jadwal Mandiri Online',
                      desc: 'Pelanggan bisa memilih tanggal & jam slot langsung di web tanpa harus chat bolak-balik.',
                      icon: Calendar,
                      active: barber.features?.booking !== false,
                      isLocked: false
                    },
                    {
                      key: 'walkIn',
                      name: 'Kasir Walk-In / Offline (Mini POS)',
                      desc: 'Aktifkan pencatatan pelanggan walk-in / offline (Tunai & QRIS) langsung dari tab Reservasi dan Statistik.',
                      icon: Receipt,
                      active: barber.features?.walkIn !== false,
                      isLocked: false
                    },
                    {
                      key: 'services',
                      name: 'Daftar Layanan & Transparansi Tarif',
                      desc: 'Menampilkan menu potong rambut, durasi pengerjaan, dan harga yang jelas untuk pelanggan.',
                      icon: Scissors,
                      active: barber.features?.services !== false,
                      isLocked: false
                    },
                    {
                      key: 'lookbook',
                      name: 'Galeri Portofolio Hasil Potong (Lookbook)',
                      desc: 'Pamerkan foto hasil guntingan terbaik. Matikan jika kamu belum sempat mengunggah foto portofolio.',
                      icon: Sparkles,
                      active: barber.features?.lookbook !== false,
                      isLocked: false
                    },
                    {
                      key: 'tipping',
                      name: 'Sawer Tip Digital (Tip Kopi)',
                      desc: 'Beri opsi bagi pelanggan yang puas untuk mengirim tip apresiasi kopi secara digital via QRIS.',
                      icon: Coffee,
                      active: barber.features?.tipping !== false,
                      isLocked: false
                    },
                    {
                      key: 'location',
                      name: 'Lokasi Barber & Titik Pin Google Maps',
                      desc: 'Menampilkan alamat, pin peta interaktif, dan rute Google Maps agar pelanggan mudah menemukan lokasi barber / basecamp.',
                      icon: MapPin,
                      active: barber.features?.location !== false,
                      isLocked: false
                    },
                    {
                      key: 'team',
                      name: 'Tim Capster (Banyak Tukang Cukur)',
                      desc: 'Aktifkan jika usahamu memiliki beberapa capster. Pelanggan bisa memilih capster saat booking jadwal.',
                      icon: Users,
                      active: isBarberPlan && barber.features?.team === true,
                      isLocked: !isBarberPlan,
                      lockLabel: 'Paket Barber Studio'
                    }
                  ].map((feat) => {
                    const Icon = feat.icon;
                    return (
                      <div key={feat.key} className="py-3.5 flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            feat.isLocked 
                              ? 'bg-amber-100/70 text-amber-700' 
                              : feat.active ? 'bg-[#D9E5DC] text-[#285844]' : 'bg-neutral-100 text-neutral-400'
                          }`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-[#171717]">{feat.name}</span>
                              {feat.isLocked ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleFeature(feat.key)}
                                  className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full flex items-center gap-1 hover:bg-amber-200 transition-colors cursor-pointer"
                                  title="Fitur terkunci, klik untuk upgrade"
                                >
                                  <span>🔒 {feat.lockLabel}</span>
                                </button>
                              ) : (
                                <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded font-semibold ${
                                  feat.active ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-100 text-neutral-500'
                                }`}>
                                  {feat.active ? 'Aktif' : 'Nonaktif'}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">{feat.desc}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleFeature(feat.key)}
                          className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 mt-1 ${
                            feat.isLocked 
                              ? 'bg-neutral-200 border border-neutral-300' 
                              : feat.active ? 'bg-[#285844]' : 'bg-neutral-300'
                          }`}
                          title={feat.isLocked ? `Fitur khusus ${feat.lockLabel}` : feat.active ? 'Klik untuk mematikan' : 'Klik untuk menyalakan'}
                        >
                          <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform flex items-center justify-center text-[8px] ${
                            feat.isLocked ? 'left-1 text-neutral-400' : feat.active ? 'right-1' : 'left-1'
                          }`}>
                            {feat.isLocked && '🔒'}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB: TIM CAPSTER (KELOLA CAPSTER TOKO)     */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'team' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              {!isBarberPlan ? (
                <div className="bg-white p-8 sm:p-12 rounded-2xl border border-neutral-200 text-center max-w-lg mx-auto space-y-4 shadow-sm">
                  <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto shadow-2xs">
                    <Crown className="w-8 h-8 text-amber-600" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                      Eksklusif Paket Barber (Rp 99K/bln)
                    </span>
                    <h3 className="font-display font-black text-xl text-[#171717] mt-3">
                      Manajemen Tim & Multi-Capster
                    </h3>
                    <p className="text-xs text-neutral-600 leading-relaxed mt-1.5 max-w-sm mx-auto">
                      Kelola profil seluruh staf capster tokomu, jadwal kerja terpisah, dan fitur pemilihan capster oleh pelanggan saat booking online.
                    </p>
                  </div>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setIsUpgradeModalOpen(true)}
                      className="px-6 py-3 bg-[#285844] hover:bg-[#1E4334] text-white font-bold text-xs rounded-xl shadow-sm transition-transform active:scale-95 cursor-pointer"
                    >
                      Tingkatkan ke Paket Barber
                    </button>
                  </div>
                </div>
              ) : (
                <>
              
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200/90 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#285844]" />
                      <span>Daftar Tim Capster ({ (barber.teamMembers || []).length })</span>
                    </h2>
                    <p className="text-xs text-neutral-500 mt-1">
                      Tambahkan tukang cukur (capster) yang bekerja di barbershop ini agar pelanggan bisa memilih saat booking.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setNewTeamName('');
                      setNewTeamSpecialty('');
                      setNewTeamSchedule('Setiap Hari');
                      setNewTeamPhoto('');
                      setNewTeamQrisString('');
                      setNewTeamQrisMerchant('');
                      setIsAddTeamOpen(true);
                    }}
                    className="px-3.5 py-2 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Capster</span>
                  </button>
                </div>

                {/* Hidden input untuk upload/ganti foto QRIS capster existing */}
                <input
                  type="file"
                  ref={memberQrisInputRef}
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadMemberQris(file);
                    e.target.value = '';
                  }}
                />

                {/* Team member cards */}
                {(barber.teamMembers || []).length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-dashed border-neutral-200 text-neutral-400">
                    <Users className="w-10 h-10 mx-auto mb-2 opacity-40 text-neutral-400" />
                    <p className="text-xs font-semibold text-neutral-700">Belum ada capster yang didaftarkan</p>
                    <p className="text-[11px] text-neutral-500 mt-1 max-w-sm mx-auto">
                      Klik tombol "Tambah Capster" di atas untuk menambahkan tukang cukur pertama di barbershopmu.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                    {(barber.teamMembers || []).map((m) => {
                      const capsterStatus = String(m.status || 'AVAILABLE').toUpperCase();
                      const isCutting = capsterStatus === 'CUTTING' || capsterStatus === 'IN_SERVICE';
                      const isOff = capsterStatus === 'OFF';
                      const activeBookingsCount = getCapsterActiveBookings(m.id, m.name).length;

                      return (
                        <div key={m.id} className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                          isOff ? 'bg-neutral-100/70 border-neutral-300' : isCutting ? 'bg-amber-50/40 border-amber-200' : 'bg-neutral-50/50 border-neutral-200'
                        }`}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-12 h-12 rounded-full overflow-hidden bg-neutral-200 border border-neutral-300 shrink-0 relative">
                                {m.photo ? (
                                  <img src={m.photo} alt={m.name} className="w-full h-full object-cover" />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center font-bold text-sm text-neutral-500">
                                    {m.name?.charAt(0) || 'C'}
                                  </div>
                                )}
                                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                                  isOff ? 'bg-neutral-400' : isCutting ? 'bg-amber-500' : 'bg-emerald-500'
                                }`} />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="font-display font-bold text-sm text-[#171717] truncate">{m.name}</h4>
                                  <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-full ${
                                    isOff 
                                      ? 'bg-neutral-200 text-neutral-700' 
                                      : isCutting 
                                      ? 'bg-amber-100 text-amber-800' 
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}>
                                    {isOff ? '🏖️ Libur' : isCutting ? 'Sedang Cukur' : 'Free'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-neutral-500 truncate">{m.specialty || 'Capster Professional'}</p>
                                <span className="text-[10px] text-neutral-400 font-mono block mt-0.5">{m.schedule || 'Shift Harian'}</span>
                                <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                  {m.qrisString ? (
                                    <>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                        <QrCode className="w-3 h-3" />
                                        <span>QRIS: {m.qrisMerchant || 'Terpasang'}</span>
                                      </span>
                                      <button
                                        type="button"
                                        disabled={updatingCapsterId === m.id}
                                        onClick={() => {
                                          memberQrisTargetIdRef.current = m.id;
                                          memberQrisInputRef.current?.click();
                                        }}
                                        className="text-[10px] font-semibold text-[#285844] hover:underline cursor-pointer"
                                      >
                                        Ganti
                                      </button>
                                      <button
                                        type="button"
                                        disabled={updatingCapsterId === m.id}
                                        onClick={async () => {
                                          setUpdatingCapsterId(m.id);
                                          await updateBarberTeamMember(barber.id, m.id, { qrisString: '', qrisMerchant: '' });
                                          setUpdatingCapsterId(null);
                                          showToast(`QRIS pribadi ${m.name} dihapus`);
                                        }}
                                        className="text-[10px] font-semibold text-red-600 hover:underline cursor-pointer"
                                      >
                                        Hapus
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={updatingCapsterId === m.id}
                                      onClick={() => {
                                        memberQrisTargetIdRef.current = m.id;
                                        memberQrisInputRef.current?.click();
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-300 text-[10px] font-semibold cursor-pointer"
                                    >
                                      <QrCode className="w-3 h-3 text-[#285844]" />
                                      <span>{updatingCapsterId === m.id ? 'Membaca QRIS...' : '+ Pasang QRIS Pribadi'}</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                deleteBarberTeamMember(barber.id, m.id);
                                showToast(`Capster ${m.name} berhasil dihapus`);
                              }}
                              className="p-1.5 text-neutral-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer shrink-0"
                              title="Hapus Capster"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Sedang melayani info & Action button */}
                          <div className="pt-2 border-t border-neutral-200/60 flex items-center justify-between gap-2 flex-wrap">
                            <div className="text-[11px] text-neutral-600 min-w-0">
                              {isOff ? (
                                <span className="text-[10.5px] text-neutral-400 font-medium italic">
                                  🏖️ Sedang libur / off hari ini
                                </span>
                              ) : isCutting ? (
                                <span className="flex items-center gap-1 text-amber-900 font-medium truncate">
                                  <Scissors className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                  <span>Melayani: <strong>{m.activeCustomerName || 'Pelanggan'}</strong></span>
                                </span>
                              ) : (
                                <span className="text-[10.5px] text-neutral-500">
                                  Antrean aktif: <strong className="text-[#285844]">{activeBookingsCount} booking</strong>
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => setActiveTab('bookings')}
                              className="text-[10.5px] font-semibold text-[#285844] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <span>Atur Live di Reservasi</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            
                </>
              )}
            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB 1: PROFIL & IDENTITAS BARBER           */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'profile' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              {/* Profile Card */}
              <div className="bg-white p-4 sm:p-6 rounded-xl border border-neutral-200/90 shadow-2xs space-y-5">
                <h2 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                  <User className="w-4 h-4 text-[#285844]" />
                  <span>Identitas & Foto Profil</span>
                </h2>

                {/* ─── REAL PHOTO UPLOADER (SUPABASE STORAGE & DATA URL) ─── */}
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-2">
                    Foto Profil Barber
                  </label>
                  
                  {/* Hidden native file input */}
                  <input 
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                  />

                  <div 
                    onDragOver={(e) => { e.preventDefault(); setIsDraggingPhoto(true); }}
                    onDragLeave={() => setIsDraggingPhoto(false)}
                    onDrop={handleDropPhoto}
                    className={`p-4 sm:p-5 rounded-2xl border-2 transition-all flex flex-col sm:flex-row items-center gap-5 ${
                      isDraggingPhoto 
                        ? 'border-[#285844] bg-[#D9E5DC]/30 scale-[1.01]' 
                        : 'border-neutral-200 bg-neutral-50/80 hover:border-neutral-300'
                    }`}
                  >
                    {/* Avatar circle with interactive camera hover */}
                    <div 
                      onClick={() => fileInputRef.current?.click()}
                      className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-white shadow-md group cursor-pointer shrink-0 bg-neutral-100 flex items-center justify-center"
                      title="Klik untuk memilih foto dari galeri/perangkat"
                    >
                      {barber.photo ? (
                        <img 
                          src={barber.photo} 
                          alt={barber.name} 
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                      ) : (
                        <span className="font-display font-black text-2xl text-neutral-400">
                          {(barber.name || 'B').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[11px] font-semibold">
                        <Camera className="w-5 h-5 mb-0.5" />
                        <span>Pilih Foto</span>
                      </div>
                      {isUploadingPhoto && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white text-[10px] font-bold">
                          <RefreshCw className="w-5 h-5 animate-spin mb-1 text-emerald-400" />
                          <span>Mengupload...</span>
                        </div>
                      )}
                    </div>

                    {/* Action buttons & explanation */}
                    <div className="flex-1 text-center sm:text-left space-y-2">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploadingPhoto}
                          className="px-3.5 py-2 bg-[#171717] hover:bg-neutral-800 text-white text-xs font-semibold rounded-lg flex items-center gap-2 transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          <span>{isUploadingPhoto ? 'Mengupload...' : 'Pilih Foto Baru'}</span>
                        </button>

                        {barber.photo && (
                          <button
                            type="button"
                            onClick={() => {
                              handleProfileFieldChange('photo', '');
                              showToast('Foto profil berhasil dihapus');
                            }}
                            className="px-3 py-2 bg-neutral-100 hover:bg-red-50 hover:text-red-600 text-neutral-600 text-xs font-medium rounded-lg transition-colors cursor-pointer"
                          >
                            Hapus Foto
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <p className="text-[11px] text-neutral-500 leading-relaxed">
                          Tarik & lepas foto langsung atau klik tombol di atas.
                        </p>
                        {profileStats ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-medium w-fit">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Dikompres otomatis: {profileStats.originalFormatted} → {profileStats.compressedFormatted} (hemat {profileStats.savedPercent}%)</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 text-neutral-400 text-[11px]">
                            <Sparkles className="w-3 h-3 text-[#285844]" />
                            <span>Otomatis dikompres & dipotong 1:1 persegi.</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* ─── BANNER HEADER UPLOADER (COVER PROFILE) ─── */}
                <div className="pt-2 border-t border-neutral-100">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-neutral-700 block">
                      Foto Banner Header (Cover Bio Link)
                    </label>
                    <span className="text-[11px] text-neutral-400 font-medium">
                      Tampil di bagian atas profil bio link
                    </span>
                  </div>

                  {/* Hidden file input for banner */}
                  <input 
                    type="file"
                    ref={bannerFileInputRef}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleBannerFileSelect(file);
                      e.target.value = '';
                    }}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                  />

                  {/* Banner Display or Upload Dropzone */}
                  {(pendingBannerPreview || barber?.bannerImage) ? (
                    <div className="space-y-3 mb-3">
                      {/* Banner Preview Card */}
                      <div className="relative rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-900 h-36 sm:h-44 group shadow-sm">
                        <img 
                          src={pendingBannerPreview || barber?.bannerImage} 
                          alt="Banner Preview" 
                          className="w-full h-full object-cover opacity-90 transition-transform group-hover:scale-102"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/40" />

                        {/* Logo & Share mock */}
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                          <div className="flex items-center gap-1.5 opacity-90">
                            <Logo variant="compact" size="sm" className="text-white drop-shadow" />
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-black/40 text-white backdrop-blur-sm border border-white/20 text-[10px] font-semibold flex items-center gap-1">
                            <Share2 className="w-3 h-3" /> Share
                          </span>
                        </div>

                        {/* Top banner status badge */}
                        <div className="absolute bottom-3 left-3 z-10 pointer-events-none">
                          {pendingBannerPreview ? (
                            <span className="px-2.5 py-1 rounded-md bg-amber-500/90 text-white text-[10px] font-bold backdrop-blur-sm shadow-sm flex items-center gap-1">
                              <Eye className="w-3 h-3" /> Pratinjau Baru (Belum Disimpan)
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-md bg-[#285844]/90 text-white text-[10px] font-semibold backdrop-blur-sm shadow-sm flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Banner Aktif di Link Bio
                            </span>
                          )}
                        </div>

                        {/* Loading indicator */}
                        {(isCompressingBanner || isSavingBanner) && (
                          <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center text-white text-xs font-bold z-20">
                            <RefreshCw className="w-6 h-6 animate-spin mb-1.5 text-emerald-400" />
                            <span>{isCompressingBanner ? 'Mengompres Foto Banner...' : 'Menyimpan Banner ke Database...'}</span>
                          </div>
                        )}
                      </div>

                      {/* Actions: Simpan, Ganti & Hapus */}
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Tombol Simpan Banner */}
                        <button
                          type="button"
                          onClick={handleSaveBanner}
                          disabled={isSavingBanner || isCompressingBanner}
                          className={`px-4 py-2 font-semibold text-xs rounded-xl flex items-center gap-2 transition-all cursor-pointer shadow-sm ${
                            pendingBannerPreview 
                              ? 'bg-[#285844] hover:bg-[#1E4334] text-white ring-2 ring-[#285844]/30 active:scale-95' 
                              : 'bg-neutral-900 hover:bg-neutral-800 text-white'
                          } disabled:opacity-50`}
                        >
                          {isSavingBanner ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Menyimpan...</span>
                            </>
                          ) : (
                            <>
                              <Save className="w-3.5 h-3.5" />
                              <span>{pendingBannerPreview ? 'Simpan Banner Sekarang' : 'Simpan Banner'}</span>
                            </>
                          )}
                        </button>

                        {/* Tombol Ganti Banner */}
                        <button
                          type="button"
                          onClick={() => bannerFileInputRef.current?.click()}
                          disabled={isSavingBanner || isCompressingBanner}
                          className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 text-xs font-semibold rounded-xl flex items-center gap-2 transition-all active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          <span>Ganti Foto</span>
                        </button>

                        {/* Tombol Batal jika sedang pratinjau banner baru */}
                        {pendingBannerPreview && (
                          <button
                            type="button"
                            onClick={handleCancelPendingBanner}
                            disabled={isSavingBanner}
                            className="px-3 py-2 text-neutral-500 hover:text-neutral-700 text-xs font-medium cursor-pointer"
                          >
                            Batal
                          </button>
                        )}

                        {/* Tombol Hapus Banner */}
                        <button
                          type="button"
                          onClick={handleDeleteBanner}
                          disabled={isSavingBanner || isCompressingBanner}
                          className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-medium rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Banner</span>
                        </button>
                      </div>

                      {/* Compression Stats Badge */}
                      {bannerStats && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Dikompres: {bannerStats.originalFormatted} → {bannerStats.compressedFormatted} (hemat {bannerStats.savedPercent}%)</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div 
                      onClick={() => bannerFileInputRef.current?.click()}
                      className="relative rounded-2xl border-2 border-dashed border-neutral-300 hover:border-[#285844] bg-neutral-50/70 hover:bg-[#D9E5DC]/15 p-6 sm:p-7 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 group mb-3 shadow-xs"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-white border border-neutral-200 group-hover:border-[#285844]/40 group-hover:bg-[#D9E5DC]/30 text-neutral-600 group-hover:text-[#285844] flex items-center justify-center transition-all shadow-xs">
                        <UploadCloud className="w-6 h-6" />
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-[#171717] group-hover:text-[#285844] block">
                          Unggah Foto Banner Toko
                        </span>
                        <p className="text-[11px] text-neutral-500 max-w-sm leading-relaxed mx-auto">
                          Pilih foto dari galeri HP atau komputer. Foto langsung terlihat di preview layar HP sebelum disimpan.
                        </p>
                      </div>
                      <div className="mt-1 px-4 py-2 bg-[#171717] group-hover:bg-[#285844] text-white text-xs font-semibold rounded-xl flex items-center gap-2 transition-colors shadow-xs">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Pilih Foto Banner</span>
                      </div>

                      {isCompressingBanner && (
                        <div className="absolute inset-0 bg-white/85 backdrop-blur-xs flex flex-col items-center justify-center text-[#171717] text-xs font-bold rounded-2xl z-20">
                          <RefreshCw className="w-6 h-6 animate-spin mb-1.5 text-[#285844]" />
                          <span>Mengompres & Menyiapkan Pratinjau...</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Kota / Wilayah (Pill Lokasi Profil) */}
                  <div className="pt-1">
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Kota / Wilayah (Pill Lokasi Profil)
                    </label>
                    <input 
                      type="text"
                      value={barber.locationCity || ''}
                      onChange={(e) => handleProfileFieldChange('locationCity', e.target.value)}
                      placeholder="e.g. Jakarta, Bandung, Surabaya, Medan, Denpasar, dll"
                      className="w-full text-xs font-medium p-2.5 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                </div>

                {/* Name & Handle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Nama Barber / Toko</label>
                    <input 
                      type="text"
                      value={barber.name}
                      onChange={(e) => handleProfileFieldChange('name', e.target.value)}
                      placeholder="e.g. Reza Fade"
                      className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-neutral-700">Username / Slug Bio Link</label>
                      {slugStatus.msg ? (
                        <span className="text-[11px] text-rose-500 font-medium">{slugStatus.msg}</span>
                      ) : (
                        <span className="text-[11px] text-emerald-600 font-mono font-medium">{appDomain}/{slugInput || '...'}</span>
                      )}
                    </div>
                    <div className="flex items-center bg-neutral-50 border border-neutral-300 rounded-xl px-3 focus-within:border-neutral-900 focus-within:bg-white transition-colors">
                      <span className="text-xs font-mono text-neutral-400 select-none">{appDomain}/</span>
                      <input 
                        type="text"
                        value={slugInput}
                        onChange={(e) => handleSlugChange(e.target.value)}
                        onBlur={handleSlugBlur}
                        placeholder="username-kamu"
                        className="w-full text-sm font-mono font-medium p-3 bg-transparent outline-none text-[#171717]"
                      />
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Hanya huruf kecil, angka, dan tanda hubung (-).
                    </p>
                  </div>
                </div>

                {/* Bio text */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-semibold text-neutral-700">Bio Singkat</label>
                    <span className="text-[10px] text-neutral-400 font-mono">
                      {(barber.bio || '').length} / 160 karakter
                    </span>
                  </div>
                  <textarea 
                    rows={3}
                    maxLength={160}
                    value={barber.bio}
                    onChange={(e) => handleProfileFieldChange('bio', e.target.value)}
                    placeholder="Ceritakan pengalaman, gaya potongan andalan, dan komitmen layanan kamu..."
                    className="w-full text-sm font-normal p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

              </div>

              {/* Lokasi Alamat & Titik Pin Maps Barber / Basecamp */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#285844]" />
                      <span>Lokasi, Alamat &amp; Titik Pin Google Maps</span>
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Tandai titik koordinat barber/basecamp Anda agar pelanggan mudah menemukan lokasi dan menghitung estimasi jarak Home Service.
                    </p>
                  </div>
                  {isValidCoords(barber?.features?.locationCoords) && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold self-start shrink-0">
                      📍 Titik Lokasi Aktif
                    </span>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Alamat Lengkap Barbershop / Basecamp</label>
                  <input 
                    type="text"
                    value={barber.address || ''}
                    onChange={(e) => handleProfileFieldChange('address', e.target.value)}
                    placeholder="e.g. Jl. Sudirman No. 12 / Ruko Grand Mall Blok A"
                    className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1.5">
                    Pilih Titik Lokasi di Peta (Gratis • Terintegrasi Google Maps)
                  </label>
                  <FreeMapPicker
                    value={barber?.features?.locationCoords || null}
                    pinLabel={barber?.name || 'Lokasi Barber'}
                    onChange={handleSelectBasecampCoords}
                    heightClass="h-56"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Tautan Google Maps (Otomatis dari Pin atau Custom URL)</label>
                  <input
                    type="url"
                    value={barber.mapsUrl || ''}
                    onChange={(e) => handleProfileFieldChange('mapsUrl', e.target.value)}
                    placeholder="https://www.google.com/maps/search/?api=1&query=..."
                    className="w-full text-xs font-mono p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>
              </div>

              {/* Pengaturan Tarif Ongkir Home Service (Cukur Panggilan) */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                      <Navigation className="w-4 h-4 text-[#285844]" />
                      <span>Tarif Ongkir Cukur Panggilan (Home Service)</span>
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Otomatis menghitung estimasi ongkir dari titik lokasi barber/basecamp ke rumah pelanggan khusus layanan <strong>Home Service / Hybrid</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveHomeServiceConfig}
                    disabled={isSavingHomeService}
                    className="px-4 py-2 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingHomeService ? 'Menyimpan...' : 'Simpan Tarif Ongkir'}</span>
                  </button>
                </div>

                {!isValidCoords(barber?.features?.locationCoords) && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Titik Lokasi Barber belum ditandai!</strong> Silakan klik <strong>Gunakan GPS Saya</strong> atau pilih titik di peta di atas agar sistem dapat menghitung jarak dan ongkir pelanggan.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Tarif Ongkir / km (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={effectiveHsPricePerKm}
                      onChange={(e) => setHsPricePerKmInput(e.target.value)}
                      className="w-full text-xs font-mono font-semibold p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Radius Maksimal (km)</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={effectiveHsMaxRadius}
                      onChange={(e) => setHsMaxRadiusInput(e.target.value)}
                      className="w-full text-xs font-mono font-semibold p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Gratis Ongkir s/d (km)</label>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      step={0.5}
                      value={effectiveHsFreeRadius}
                      onChange={(e) => setHsFreeRadiusInput(e.target.value)}
                      className="w-full text-xs font-mono font-semibold p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Minimal Ongkir (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={effectiveHsMinFee}
                      onChange={(e) => setHsMinFeeInput(e.target.value)}
                      className="w-full text-xs font-mono font-semibold p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                </div>
              </div>

              {/* Jam Operasional Studio & Interval Booking */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#285844]" />
                      <span>Jam Operasional & Interval Slot Booking</span>
                    </h2>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Atur jam buka, jam tutup, dan pembagian slot waktu yang akan muncul di form booking pelanggan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveOperatingHours}
                    disabled={isSavingHours}
                    className="px-4 py-2 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingHours ? 'Menyimpan...' : 'Simpan Jam'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Jam Buka Studio</label>
                    <input
                      type="time"
                      value={effectiveOpenTime}
                      onChange={(e) => setOpenTimeInput(e.target.value)}
                      className="w-full text-xs font-mono font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Jam Tutup Studio</label>
                    <input
                      type="time"
                      value={effectiveCloseTime}
                      onChange={(e) => setCloseTimeInput(e.target.value)}
                      className="w-full text-xs font-mono font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Interval Tiap Slot</label>
                    <select
                      value={effectiveSlotInterval}
                      onChange={(e) => setSlotIntervalInput(Number(e.target.value))}
                      className="w-full text-xs font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844] cursor-pointer"
                    >
                      <option value={30}>30 Menit (09:00, 09:30, ...)</option>
                      <option value={45}>45 Menit (09:00, 09:45, ...)</option>
                      <option value={60}>60 Menit / 1 Jam (09:00, 10:00, ...)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Jeda Antar Tamu (Buffer)</label>
                    <select
                      value={effectiveBufferMinutes}
                      onChange={(e) => setBufferMinutesInput(Number(e.target.value))}
                      className="w-full text-xs font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844] cursor-pointer"
                    >
                      <option value={0}>0 Menit (Langsung Nyambung)</option>
                      <option value={5}>5 Menit (Bersih-bersih Kilat)</option>
                      <option value={10}>10 Menit (Steril & Persiapan)</option>
                      <option value={15}>15 Menit (Istirahat & Sanitasi)</option>
                    </select>
                  </div>
                </div>

                {/* Sub-Card: Jam Istirahat Studio & Salat Jumat */}
                <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/70 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                        <span>☕ Waktu Istirahat Studio (Break Time & Jumat)</span>
                      </h3>
                      <p className="text-[11px] text-neutral-500 mt-0.5">
                        Otomatis kunci slot jam makan siang atau salat Jumat agar tidak bisa dibooking pelanggan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBreakEnabledInput(!effectiveBreakEnabled)}
                      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                        effectiveBreakEnabled ? 'bg-[#285844]' : 'bg-neutral-300'
                      }`}
                      title={effectiveBreakEnabled ? 'Klik untuk mematikan jam istirahat' : 'Klik untuk mengaktifkan jam istirahat'}
                    >
                      <span className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                        effectiveBreakEnabled ? 'right-1' : 'left-1'
                      }`} />
                    </button>
                  </div>

                  {effectiveBreakEnabled && (
                    <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-neutral-200/80">
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-neutral-700 block">Istirahat Siang Reguler (Senin - Kamis, Sabtu, Minggu)</span>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] text-neutral-500 block mb-1">Mulai:</span>
                            <input
                              type="time"
                              value={effectiveBreakStart}
                              onChange={(e) => setBreakStartInput(e.target.value)}
                              className="w-full text-xs font-mono font-medium p-2 bg-white border border-neutral-300 rounded-lg outline-none focus:border-[#285844]"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-neutral-500 block mb-1">Selesai:</span>
                            <input
                              type="time"
                              value={effectiveBreakEnd}
                              onChange={(e) => setBreakEndInput(e.target.value)}
                              className="w-full text-xs font-mono font-medium p-2 bg-white border border-neutral-300 rounded-lg outline-none focus:border-[#285844]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-emerald-900 block">Khusus Hari Jumat (Salat Jumat & Istirahat)</span>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[10px] text-neutral-500 block mb-1">Mulai:</span>
                            <input
                              type="time"
                              value={effectiveBreakFridayStart}
                              onChange={(e) => setBreakFridayStartInput(e.target.value)}
                              className="w-full text-xs font-mono font-medium p-2 bg-white border border-neutral-300 rounded-lg outline-none focus:border-[#285844]"
                            />
                          </div>
                          <div>
                            <span className="text-[10px] text-neutral-500 block mb-1">Selesai:</span>
                            <input
                              type="time"
                              value={effectiveBreakFridayEnd}
                              onChange={(e) => setBreakFridayEndInput(e.target.value)}
                              className="w-full text-xs font-mono font-medium p-2 bg-white border border-neutral-300 rounded-lg outline-none focus:border-[#285844]"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Pratinjau Slot Waktu */}
                <div className="bg-neutral-50 border border-neutral-200/90 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-neutral-600 font-semibold flex-wrap gap-2">
                    <span>Pratinjau Slot Jam Booking ({previewSlots.length} slot per hari):</span>
                    <span className="text-[11px] text-[#285844] font-mono">
                      {effectiveOpenTime} – {effectiveCloseTime} WIB (Tiap {effectiveSlotInterval}m, Jeda {effectiveBufferMinutes}m)
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-1">
                    {previewSlots.map((slot) => {
                      const isBreak = effectiveBreakEnabled && isSlotInBreakTime(slot, effectiveSlotInterval, previewHoursConfig, 'Senin');
                      return (
                        <span 
                          key={slot} 
                          className={`px-2 py-1 border text-[11px] font-mono rounded-lg shadow-3xs flex items-center gap-1 ${
                            isBreak 
                              ? 'bg-amber-50 border-amber-300 text-amber-800 line-through opacity-75' 
                              : 'bg-white border-neutral-200 text-neutral-800'
                          }`}
                        >
                          {slot}
                          {isBreak && <span className="no-underline text-[9px] text-amber-700">☕</span>}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB 2: DAFTAR BOOKING MASUK DARI LINK BIO  */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'bookings' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 sm:gap-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#171717]">
                    {barber.features?.walkIn !== false ? 'Reservasi & Kasir Walk-In' : 'Reservasi & Booking Masuk'}
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Antrean aktif & transaksi 24 jam terakhir. Riwayat selesai lebih dari 24 jam otomatis tersimpan di Statistik.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
                  {barber.features?.walkIn !== false && (
                    <button
                      type="button"
                      onClick={handleOpenWalkInModal}
                      className="px-3.5 py-2 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Catat Walk-In / Offline</span>
                    </button>
                  )}
                  <span className="text-xs font-mono bg-[#D9E5DC] text-[#285844] px-3 py-2 rounded-xl font-bold whitespace-nowrap shrink-0">
                    {visibleReservasiBookings.length} Transaksi
                  </span>
                </div>
              </div>

              {/* Strip Status Capster Live (Operasional 1 Layar untuk Barber Studio) */}
              {isBarberPlan && Array.isArray(barber?.teamMembers) && barber.teamMembers.length > 0 && (
                <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#285844]" />
                      <h3 className="font-display font-bold text-xs text-[#171717]">
                        Status Capster Live
                      </h3>
                      <span className="text-[10.5px] text-neutral-400">
                        • Klik nama capster untuk filter daftar
                      </span>
                    </div>
                    {selectedCapsterFilter !== 'ALL' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCapsterFilter('ALL')}
                        className="text-[11px] font-semibold text-[#285844] hover:underline cursor-pointer"
                      >
                        Tampilkan Semua Capster
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {barber.teamMembers.map((m) => {
                      const isCutting = m.status === 'CUTTING';
                      const isOff = m.status === 'OFF';
                      const isFiltered = String(selectedCapsterFilter) === String(m.id);

                      return (
                        <div
                          key={m.id}
                          className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                            isFiltered
                              ? 'border-[#285844] bg-emerald-50/40 ring-1 ring-[#285844]/20'
                              : isCutting
                              ? 'border-amber-200 bg-amber-50/40'
                              : isOff
                              ? 'border-neutral-200 bg-neutral-50 opacity-80'
                              : 'border-neutral-200 bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedCapsterFilter(isFiltered ? 'ALL' : m.id)}
                            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                            title="Klik untuk filter reservasi capster ini"
                          >
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              isCutting
                                ? 'bg-amber-100 text-amber-800'
                                : isOff
                                ? 'bg-neutral-200 text-neutral-500'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}>
                              {(m.name || 'C').charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#171717] truncate flex items-center gap-1.5">
                                <span className="truncate">{m.name}</span>
                              </div>
                              <div className="text-[10.5px] truncate">
                                {isOff ? (
                                  <span className="text-neutral-400 font-medium">🏖️ Libur</span>
                                ) : isCutting ? (
                                  <span className="text-amber-800 font-semibold">
                                    ✂️ {m.activeCustomerName || 'Sedang Cukur'}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 font-semibold">🟢 Free / Siap</span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono text-neutral-500 mt-0.5">
                                Hari ini: <strong className="text-[#171717]">{todayCapsterHeadcounts[String(m.id)] || 0} kepala</strong>
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {!isCutting && (
                              <button
                                type="button"
                                disabled={updatingCapsterId === m.id}
                                onClick={async () => {
                                  const nextStatus = isOff ? 'AVAILABLE' : 'OFF';
                                  setUpdatingCapsterId(m.id);
                                  await updateBarberTeamMember(barber.id, m.id, { status: nextStatus });
                                  setUpdatingCapsterId(null);
                                  showToast(nextStatus === 'OFF' ? `🏖️ ${m.name} set Libur` : `🟢 ${m.name} kembali Free`);
                                }}
                                className="px-2 py-1 rounded-lg text-[10px] font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-600 cursor-pointer"
                                title={isOff ? 'Aktifkan capster' : 'Set Libur'}
                              >
                                {isOff ? 'Masuk' : 'Libur'}
                              </button>
                            )}
                            {!isOff && (
                              <button
                                type="button"
                                disabled={updatingCapsterId === m.id}
                                onClick={() => handleToggleCapsterStatus(m)}
                                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-white cursor-pointer transition-all active:scale-95 ${
                                  isCutting
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-[#285844] hover:bg-[#1E4334]'
                                }`}
                              >
                                {updatingCapsterId === m.id ? '...' : isCutting ? 'Selesai' : 'Mulai'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bookings List */}
              <div className="space-y-3">
                {(() => {
                  const filteredBookingsList = selectedCapsterFilter === 'ALL'
                    ? visibleReservasiBookings
                    : visibleReservasiBookings.filter((b) => {
                        const selectedMember = (barber?.teamMembers || []).find(
                          (m) => String(m.id) === String(selectedCapsterFilter)
                        );
                        const matchId = b.capsterId && String(b.capsterId) === String(selectedCapsterFilter);
                        const matchName = selectedMember &&
                          String(b.capsterName || b.barberName || '').trim().toLowerCase() ===
                          String(selectedMember.name || '').trim().toLowerCase();
                        return matchId || matchName;
                      });

                  if (filteredBookingsList.length === 0) {
                    return (
                      <div className="bg-white p-12 text-center rounded-2xl border border-dashed border-neutral-300 text-neutral-500">
                        <Calendar className="w-10 h-10 mx-auto mb-3 text-neutral-400" />
                        <p className="font-semibold text-sm">
                          {selectedCapsterFilter === 'ALL'
                            ? 'Belum ada booking masuk dari link bio.'
                            : 'Belum ada transaksi untuk capster yang dipilih.'}
                        </p>
                        <p className="text-xs text-neutral-400 mt-1">
                          {selectedCapsterFilter === 'ALL'
                            ? 'Bagikan link biomu agar followers bisa mulai booking slot waktu.'
                            : 'Klik "Tampilkan Semua Capster" untuk melihat seluruh antrean.'}
                        </p>
                      </div>
                    );
                  }

                  return filteredBookingsList.map((b) => {
                    const shortCode = b.bookingCode || (String(b.id).startsWith('ECK-') ? b.id : `#ECK-${String(b.id).replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase()}`);

                    return (
                      <div 
                        key={b.id} 
                        className="bg-white p-4 sm:p-5 rounded-2xl border border-neutral-200/80 shadow-2xs hover:shadow-xs transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                      >
                        <div className="flex-1 space-y-1.5">
                          {/* Row 1: Short ID Code, Customer Name, Status Badge */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span 
                              className="font-mono text-xs font-bold text-[#285844] bg-[#D9E5DC]/80 border border-[#285844]/20 px-2.5 py-0.5 rounded-full select-none"
                              title={`ID Sistem: ${b.id}`}
                            >
                              {shortCode}
                            </span>
                            <span className="font-display font-bold text-sm text-[#171717]">
                              {b.customerName}
                            </span>
                            <span className={`text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full ${
                              b.status === 'Terkonfirmasi' 
                                ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-200' 
                                : b.status === 'Sedang Dilayani'
                                ? 'bg-indigo-100/80 text-indigo-800 border border-indigo-200'
                                : b.status === 'Selesai'
                                ? 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                                : 'bg-amber-100/80 text-amber-800 border border-amber-200'
                            }`}>
                              {b.status}
                            </span>
                            {b.bookingSource === 'WALK_IN' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                                Walk-In
                              </span>
                            )}
                            {b.paymentStatus === 'PAID' && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Lunas ({b.paymentMethod === 'QRIS' ? 'QRIS' : 'Tunai'})
                              </span>
                            )}
                            {b.bookingMode === 'home_service' && (
                              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                                🛵 Home Service{b.distanceKm ? ` • ${b.distanceKm} km` : ''}
                              </span>
                            )}
                          </div>

                          {/* Row 2: Service Name, Capster (if any), Price */}
                          <div className="text-xs text-neutral-600 flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[#285844]">{b.serviceName}</span>
                            {b.capsterName && (
                              <>
                                <span className="text-neutral-300">•</span>
                                <span>Capster: <strong className="text-neutral-800">{b.capsterName}</strong></span>
                              </>
                            )}
                            <span className="text-neutral-300">•</span>
                            <span className="font-mono font-medium text-neutral-700">
                              {formatRupiah(b.price)}
                              {b.bookingMode === 'home_service' && Number(b.shippingFee || 0) > 0 && (
                                <span className="text-[10.5px] text-amber-800 ml-1">
                                  (termasuk ongkir {formatRupiah(b.shippingFee)})
                                </span>
                              )}
                            </span>
                          </div>

                          {/* Row 3: Scheduled Date and Time (Clean, without WA info) */}
                          <div className="text-xs text-neutral-500 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-neutral-400 shrink-0" /> 
                            <strong className="text-neutral-700 font-semibold">{b.date} • {b.time} WIB</strong>
                          </div>

                          {/* Home Service Customer Address & Google Maps Route */}
                          {b.bookingMode === 'home_service' && (b.customerAddress || (b.customerLat && b.customerLng)) && (
                            <div className="mt-1.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70 text-[11px] text-amber-950 space-y-1.5 max-w-lg">
                              {b.customerAddress && (
                                <div className="flex items-start gap-1.5">
                                  <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                                  <span className="leading-relaxed">{b.customerAddress}</span>
                                </div>
                              )}
                              {isValidCoords({ lat: b.customerLat, lng: b.customerLng }) && (
                                <a
                                  href={buildGoogleMapsDirectionsUrl(barber?.features?.locationCoords, { lat: b.customerLat, lng: b.customerLng })}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#285844] hover:bg-[#1E4334] text-white font-bold text-[10.5px] transition-colors"
                                >
                                  <Navigation className="w-3 h-3" />
                                  <span>Buka Rute Google Maps</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          )}

                          {/* Note if customer provided any */}
                          {b.note && (
                            <p className="text-[11px] text-neutral-500 italic bg-neutral-50 p-2.5 rounded-xl border border-neutral-100 mt-1 max-w-md">
                              "{b.note}"
                            </p>
                          )}
                        </div>

                        {/* Action buttons (Auto-Sync 2 Arah dengan Status Capster) */}
                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          {b.status === 'Menunggu' && (
                            <button
                              type="button"
                              onClick={() => handleBookingActionWithCapsterSync(b, 'Terkonfirmasi', shortCode)}
                              className="px-3.5 py-2 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                            >
                              Konfirmasi
                            </button>
                          )}

                          {b.status === 'Terkonfirmasi' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleBookingActionWithCapsterSync(b, 'Sedang Dilayani', shortCode)}
                                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                              >
                                <Scissors className="w-3.5 h-3.5" />
                                <span>Mulai Cukur</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBookingActionWithCapsterSync(b, 'Selesai', shortCode)}
                                className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                              >
                                Tandai Selesai
                              </button>
                            </>
                          )}

                          {b.status === 'Sedang Dilayani' && (
                            <button
                              type="button"
                              onClick={() => handleBookingActionWithCapsterSync(b, 'Selesai', shortCode)}
                              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                            >
                              Tandai Selesai
                            </button>
                          )}

                          {b.status === 'Selesai' && (
                            <span className="text-xs text-neutral-400 font-medium px-2 py-1 flex items-center gap-1 select-none">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Selesai</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
                    {/* ══════════════════════════════════════════ */}
                    {/* ══════════════════════════════════════════ */}
          {/* TAB: SAWER TIP DIGITAL     */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'tipping' && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              {/* 1. SAWERIA-STYLE PRESET MANAGER */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-4 flex-wrap">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                      <Coffee className="w-5 h-5 text-amber-600" />
                      <span>Pilihan Paket Sawer Untuk Tip Anda</span>
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Kelola nominal cepat yang tampil di link bio kamu. Paling kecil mulai dari <strong>Rp 2.000</strong> dan bisa diaktifkan/dinonaktifkan kapan saja.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddPreset}
                      className="px-3.5 py-2 bg-[#171717] hover:bg-neutral-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Pilihan</span>
                    </button>

                  </div>
                </div>

                {/* Preset List Cards (Saweria Style) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {(tippingConfig.presets || []).map((preset, idx) => {
                    const isActive = preset.active !== false;
                    const amountNum = Number(preset.amount || 0);
                    const isBelowMin = preset.amount !== '' && preset.amount !== null && preset.amount !== undefined && amountNum < 2000;

                    return (
                      <div 
                        key={preset.id || idx} 
                        className={`p-4 rounded-xl border transition-all space-y-3 min-w-0 overflow-hidden ${
                          isActive 
                            ? 'bg-white border-neutral-200 shadow-2xs hover:border-neutral-300' 
                            : 'bg-neutral-50/70 border-neutral-200/70 opacity-60'
                        }`}
                      >
                        {/* Header: Nomor Pilihan & Switch Aktif di Bio + Delete */}
                        <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-5 h-5 rounded-md bg-amber-50 border border-amber-200/60 text-amber-800 flex items-center justify-center text-[10px] font-bold font-mono shrink-0">
                              #{idx + 1}
                            </span>
                            <span className="text-xs font-bold text-neutral-800 truncate" title={preset.label || `Paket ${idx + 1}`}>
                              {preset.label || `Paket ${idx + 1}`}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleTogglePreset(idx)}
                              className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                                isActive 
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' 
                                  : 'bg-neutral-200 text-neutral-600 hover:bg-neutral-300'
                              }`}
                              title={isActive ? 'Klik untuk nonaktifkan di bio link' : 'Klik untuk aktifkan di bio link'}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-neutral-400'}`}></span>
                              <span>{isActive ? 'Aktif di Bio' : 'Nonaktif'}</span>
                            </button>

                            {(tippingConfig.presets || []).length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleDeletePreset(idx)}
                                className="p-1 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                title="Hapus paket ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Input Nama Paket */}
                        <div>
                          <label className="text-[11px] font-semibold text-neutral-700 block mb-1">
                            Nama Paket
                          </label>
                          <div className="flex items-center gap-1.5 w-full min-w-0">
                            <span className="w-8 h-8 shrink-0 flex items-center justify-center bg-amber-50 border border-amber-200/70 rounded-lg text-amber-700">
                              <Coffee className="w-3.5 h-3.5" />
                            </span>
                            <input 
                              type="text" 
                              value={preset.label || ''}
                              onChange={(e) => handlePresetChange(idx, 'label', e.target.value)}
                              placeholder="e.g. Kopi Tubruk"
                              maxLength={30}
                              className="flex-1 min-w-0 h-8 px-2.5 bg-neutral-50 border border-neutral-200 rounded-lg text-xs font-semibold focus:border-neutral-900 focus:bg-white outline-none transition-colors"
                            />
                          </div>
                        </div>

                        {/* Input Nominal Rp (Min 2.000) */}
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-neutral-700">
                              Nominal Traktir
                            </label>
                            <span className="text-[10px] font-bold text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded">
                              Min. Rp 2.000
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 w-full min-w-0">
                            <div className="relative flex-1 min-w-0">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400 font-mono pointer-events-none">
                                Rp
                              </span>
                              <input 
                                type="text" 
                                inputMode="numeric"
                                value={preset.amount !== '' && preset.amount !== null && preset.amount !== undefined ? (Number(preset.amount) === 0 ? '' : Number(preset.amount).toLocaleString('id-ID')) : ''}
                                onChange={(e) => {
                                  const cleanDigits = e.target.value.replace(/\D/g, '');
                                  const numVal = cleanDigits === '' ? '' : parseInt(cleanDigits, 10);
                                  handlePresetChange(idx, {
                                    amount: numVal,
                                    price: numVal ? `${Math.round(numVal / 1000)}K` : ''
                                  });
                                }}
                                onBlur={() => {
                                  const num = Number(preset.amount);
                                  if (!num || num < 2000) {
                                    handlePresetChange(idx, {
                                      amount: 2000,
                                      price: '2K'
                                    });
                                    showToast('Nominal minimal adalah Rp 2.000 (disesuaikan otomatis)');
                                  }
                                }}
                                placeholder="2.000"
                                className={`w-full h-8 pl-8 pr-2 bg-neutral-50 border rounded-lg text-xs font-mono font-bold outline-none transition-all ${
                                  isBelowMin
                                    ? 'border-rose-400 bg-rose-50/20 text-rose-600 focus:border-rose-500'
                                    : 'border-neutral-200 text-neutral-900 focus:border-neutral-900 focus:bg-white'
                                }`}
                              />
                            </div>

                            {/* Quick Stepper Shortcut Buttons */}
                            <button
                              type="button"
                              disabled={amountNum <= 2000}
                              onClick={() => {
                                const current = amountNum || 2000;
                                const nextVal = Math.max(2000, current - 1000);
                                handlePresetChange(idx, {
                                  amount: nextVal,
                                  price: `${Math.round(nextVal / 1000)}K`
                                });
                              }}
                              className="h-8 px-2 bg-neutral-100 hover:bg-neutral-200 disabled:opacity-35 disabled:hover:bg-neutral-100 text-neutral-700 rounded-lg text-[10px] font-bold font-mono transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
                              title="Kurangi Rp 1.000"
                            >
                              -1K
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const current = amountNum || 2000;
                                const nextVal = current + 1000;
                                handlePresetChange(idx, {
                                  amount: nextVal,
                                  price: `${Math.round(nextVal / 1000)}K`
                                });
                              }}
                              className="h-8 px-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-lg text-[10px] font-bold font-mono transition-colors shrink-0 cursor-pointer"
                              title="Tambah Rp 1.000"
                            >
                              +1K
                            </button>
                          </div>

                          {isBelowMin && (
                            <p className="text-[10px] text-rose-500 font-medium mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3 shrink-0" />
                              <span>Di bawah Rp 2.000 tidak bisa (klik luar untuk reset 2K)</span>
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Info Text */}
                <p className="text-[11px] text-neutral-400 italic pt-1">
                  * Catatan: Hanya pilihan dengan status <strong className="text-emerald-700">Aktif di Bio</strong> yang akan tampil sebagai tombol traktir cepat di halaman bio link pelanggan.
                </p>
              </div>

              {/* 2. PENGATURAN AJAKAN DI BIO LINK */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="border-b border-neutral-100 pb-3">
                  <h3 className="font-display font-bold text-sm text-[#171717] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>Teks Ajakan & Ucapan Terima Kasih</span>
                  </h3>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Sesuaikan pesan sapaan traktir kopi yang dibaca pelanggan di bio kamu.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Judul Ajakan di Bio
                    </label>
                    <input 
                      type="text" 
                      value={tippingConfig.title || ''}
                      onChange={(e) => handleTippingFieldChange('title', e.target.value)}
                      placeholder="Traktir Kopi Capster"
                      className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-medium focus:border-neutral-900 focus:bg-white outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Pesan Ucapan Terima Kasih
                    </label>
                    <input 
                      type="text" 
                      value={tippingConfig.thankYouMessage || ''}
                      onChange={(e) => handleTippingFieldChange('thankYouMessage', e.target.value)}
                      placeholder="Terima kasih banyak atas tip kopinya!"
                      className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-medium focus:border-neutral-900 focus:bg-white outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 3. RIWAYAT TRANSAKSI TIP MASUK */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#171717] flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-neutral-700" />
                      <span>Riwayat Tip Diterima</span>
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Daftar seluruh apresiasi tip kopi yang dikirimkan pelanggan melalui link bio kamu.
                    </p>
                  </div>

                  {/* Filter Periode Waktu Tip Kopi */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="p-1 bg-neutral-100 rounded-xl flex items-center gap-1 overflow-x-auto hide-scrollbar">
                      {PERIOD_OPTIONS.map((p) => {
                        const isSelected = tipsFilterPeriod === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setTipsFilterPeriod(p.id)}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                              isSelected
                                ? 'bg-white text-neutral-900 shadow-2xs'
                                : 'text-neutral-500 hover:text-neutral-900'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Sub-header Banner Ringkasan Periode Terpilih */}
                <div className="flex items-center justify-between text-xs text-neutral-600 bg-neutral-50 border border-neutral-200/80 rounded-xl px-3.5 py-2.5 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-neutral-900">
                      Periode: {PERIOD_OPTIONS.find(p => p.id === tipsFilterPeriod)?.label}
                    </span>
                    <span className="text-neutral-300">•</span>
                    <span>{filteredTipsList.length} transaksi</span>
                  </div>
                  <div className="font-mono font-bold text-emerald-800">
                    Total: {formatRupiah(filteredTipsTotal)}
                  </div>
                </div>

                {/* Rekap Tip per Capster (agar tip via QRIS Studio tetap terpisah per capster) */}
                {filteredTipsByCapster.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {filteredTipsByCapster.map((capTip) => (
                      <div
                        key={capTip.name}
                        className="px-3 py-1.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs flex items-center gap-2"
                      >
                        <span className="font-bold text-amber-950">{capTip.name}</span>
                        <span className="text-[11px] text-amber-800 font-mono font-bold">
                          {formatRupiah(capTip.total)} ({capTip.count}x)
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {filteredTipsList.length === 0 ? (
                  <div className="py-10 text-center text-neutral-400">
                    <Coffee className="w-6 h-6 mx-auto mb-2 opacity-40 text-neutral-500" />
                    <p className="text-xs font-medium text-neutral-600">
                      Belum ada tip yang masuk untuk periode {PERIOD_OPTIONS.find(p => p.id === tipsFilterPeriod)?.label}
                    </p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      Data otomatis ter-refresh setiap pergantian hari.
                    </p>
                    {tipsFilterPeriod !== 'all' && tipsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setTipsFilterPeriod('all')}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#285844] hover:underline cursor-pointer"
                      >
                        Lihat Semua Riwayat Tip ({tipsList.length} Transaksi) →
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 text-neutral-500 text-[11px]">
                          <th className="py-2.5 px-3 font-semibold">Pelanggan</th>
                          <th className="py-2.5 px-3 font-semibold">Penerima</th>
                          <th className="py-2.5 px-3 font-semibold">Nominal</th>
                          <th className="py-2.5 px-3 font-semibold">Paket</th>
                          <th className="py-2.5 px-3 font-semibold">Pesan Apresiasi</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {filteredTipsList.map((tip) => {
                          const { cleanCustomerName, capsterRecipient } = parseTipRecipient(tip);
                          return (
                          <tr key={tip.id} className="hover:bg-neutral-50/70 transition-colors">
                            <td className="py-3 px-3 font-semibold text-neutral-900">
                              {cleanCustomerName}
                            </td>
                            <td className="py-3 px-3">
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[10.5px] font-semibold whitespace-nowrap">
                                {capsterRecipient}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-bold text-emerald-700 font-mono">
                              +Rp {Number(tip.amount || 0).toLocaleString('id-ID')}
                            </td>
                            <td className="py-3 px-3 text-neutral-600">
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-[11px] font-medium border border-amber-200/60">
                                {tip.coffeeLabel || 'Kopi'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-neutral-600 max-w-xs truncate italic">
                              "{tip.message || '-'}"
                            </td>
                            <td className="py-3 px-3 text-neutral-400 font-mono text-right text-[11px]">
                              {formatLedgerDate(tip.date)}
                            </td>
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB 3: MENU LAYANAN & TARIF HARGA          */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'services' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#171717]">Daftar Layanan & Tarif</h2>
                  <p className="text-xs text-neutral-500">
                    Layanan ini akan tampil di profil bio kamu dengan harga transparan dan estimasi waktu.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddService}
                  className="px-4 py-2.5 bg-[#285844] hover:bg-[#1E4334] text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-transform active:scale-95 whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Tambah Layanan</span>
                </button>
              </div>

              {/* Kuota Layanan Status Banner */}
              <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-medium ${
                isFreePlan 
                  ? 'bg-amber-50/70 border-amber-200/80 text-amber-900' 
                  : 'bg-emerald-50/70 border-emerald-200/80 text-emerald-900'
              }`}>
                <div className="flex items-center gap-2">
                  {isFreePlan ? <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  <span>
                    {isFreePlan ? (
                      <>Kuota Menu Layanan: <strong className="font-bold">{serviceCount}/5</strong> digunakan (Paket Free)</>
                    ) : (
                      <>Menu Layanan <strong>Unlimited aktif</strong></>
                    )}
                  </span>
                </div>
                {isFreePlan && (
                  <button
                    type="button"
                    onClick={() => setIsUpgradeModalOpen(true)}
                    className="text-xs font-bold text-[#285844] hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    Tingkatkan ke Unlimited →
                  </button>
                )}
              </div>

              {/* Service Cards List */}
              <div className="space-y-3">
                {(barber.services || []).length === 0 ? (
                  <div className="bg-white p-12 text-center rounded-2xl border border-dashed border-neutral-300 text-neutral-500">
                    <Scissors className="w-10 h-10 mx-auto mb-3 text-neutral-400" />
                    <p className="font-semibold text-sm">Belum ada layanan yang ditambahkan.</p>
                    <button
                      onClick={handleOpenAddService}
                      className="mt-3 px-4 py-2 bg-[#285844] text-white text-xs font-semibold rounded-xl"
                    >
                      Buat Layanan Pertama
                    </button>
                  </div>
                ) : (
                  (barber.services || []).map((srv) => (
                    <div 
                      key={srv.id} 
                      className={`bg-white p-4 sm:p-5 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                        srv.active !== false ? 'border-neutral-200 shadow-sm' : 'border-neutral-200 opacity-60 bg-neutral-50'
                      }`}
                    >
                      <div className="flex-1">
                        <div className="flex items-center flex-wrap gap-2 mb-1">
                          <h3 className="font-display font-bold text-base text-[#171717]">{srv.name}</h3>
                          {(() => {
                            const modeInfo = SERVICE_MODES.find((m) => m.id === normalizeServiceMode(srv.serviceMode)) || SERVICE_MODES[0];
                            const modeCls = modeInfo.id === 'home_service'
                              ? 'bg-amber-100 text-amber-900 border border-amber-200'
                              : modeInfo.id === 'hybrid'
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : 'bg-neutral-100 text-neutral-700 border border-neutral-200';
                            return (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${modeCls}`}>
                                {modeInfo.badge}
                              </span>
                            );
                          })()}
                          {srv.tag && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#D9E5DC] text-[#285844] font-semibold">
                              {srv.tag}
                            </span>
                          )}
                          <span className="text-xs font-mono text-neutral-400">• {srv.duration}</span>
                        </div>
                        {srv.desc && (
                          <p className="text-xs text-neutral-600 line-clamp-1">{srv.desc}</p>
                        )}
                        <span className="font-mono font-bold text-sm text-[#285844] mt-1 block">
                          {formatRupiah(srv.price)}
                        </span>
                      </div>

                      {/* Controls */}
                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => toggleBarberService(barber.id, srv.id)}
                          className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                            srv.active !== false 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : 'bg-neutral-200 text-neutral-600'
                          }`}
                        >
                          {srv.active !== false ? 'Aktif' : 'Disembunyikan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditService(srv)}
                          className="p-2 text-neutral-600 hover:text-black hover:bg-neutral-100 rounded-lg transition-colors"
                          title="Edit Layanan"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteBarberService(barber.id, srv.id)}
                          className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Hapus Layanan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB 4: PORTFOLIO & LOOKBOOK               */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'lookbook' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#171717]">Feed & Galeri</h2>
                  <p className="text-xs text-neutral-500">
                    Unggah foto untuk feed profil Anda 
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isLookbookLimitReached) {
                      setIsUpgradeModalOpen(true);
                      showToast('Batas kuota 10 foto portofolio untuk Paket Free telah tercapai');
                      return;
                    }
                    setIsAddLookbookOpen(true);
                  }}
                  className="px-4 py-2.5 bg-[#285844] hover:bg-[#1E4334] text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 shadow-sm transition-transform active:scale-95 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Postingan Baru</span>
                </button>
              </div>

              {/* Kuota Portofolio Status Banner */}
              <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-medium ${
                isFreePlan 
                  ? 'bg-amber-50/70 border-amber-200/80 text-amber-900' 
                  : 'bg-emerald-50/70 border-emerald-200/80 text-emerald-900'
              }`}>
                <div className="flex items-center gap-2">
                  {isFreePlan ? <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  <span>
                    {isFreePlan ? (
                      <>Kuota Feed & Portofolio: <strong className="font-bold">{lookbookCount}/10</strong> diunggah (Paket Free)</>
                    ) : (
                      <>Feed Postingan <strong>Unlimited aktif</strong></>
                    )}
                  </span>
                </div>
                {isFreePlan && (
                  <button
                    type="button"
                    onClick={() => setIsUpgradeModalOpen(true)}
                    className="text-xs font-bold text-[#285844] hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    Tingkatkan ke Unlimited →
                  </button>
                )}
              </div>

              {/* Lookbook Grid (Instagram Style) */}
              {(barber.lookbook || []).length === 0 ? (
                <div className="bg-white p-10 text-center rounded-2xl border border-dashed border-neutral-300 text-neutral-500">
                  <Eye className="w-9 h-9 mx-auto mb-2 text-neutral-400" />
                  <p className="font-semibold text-sm">Belum ada postingan feed.</p>
                  <p className="text-xs text-neutral-400 mt-0.5">Unggah foto.</p>
                  <button
                    type="button"
                    onClick={() => setIsAddLookbookOpen(true)}
                    className="mt-3.5 px-4 py-2 bg-[#285844] text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Buat Postingan Pertama
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  {(barber.lookbook || []).map((item) => (
                    <div key={item.id} className="group relative bg-white rounded-2xl overflow-hidden border border-neutral-200 shadow-sm flex flex-col">
                      <div className="aspect-square w-full overflow-hidden bg-neutral-950 relative flex items-center justify-center p-1">
                        <img 
                          src={item.img} 
                          alt={item.title} 
                          className="max-w-full max-h-full w-auto h-auto object-contain group-hover:scale-105 transition-transform duration-300" 
                        />
                        <button
                          type="button"
                          onClick={() => deleteBarberLookbook(barber.id, item.id)}
                          className="absolute top-2 right-2 p-1.5 bg-black/70 hover:bg-red-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-10 cursor-pointer"
                          title="Hapus foto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        {item.tag && (
                          <span className="absolute bottom-2 left-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/70 text-white backdrop-blur-sm">
                            #{item.tag}
                          </span>
                        )}
                      </div>
                      <div className="p-3">
                        <h4 className="font-display font-medium text-xs text-[#171717] line-clamp-2 leading-snug">{item.title}</h4>
                      </div>
                    </div>
                  ))}
                </div>
              )}

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB 5: TAUTAN TAMBAHAN & MEDSOS            */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'links' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              {/* Social Channels */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
                <h2 className="font-display font-bold text-base text-[#171717] flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#285844]" />
                  <span>Akun Media Sosial Utama</span>
                </h2>

                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">Instagram URL</label>
                    <input 
                      type="text" 
                      value={barber.instagram || ''} 
                      onChange={(e) => handleProfileFieldChange('instagram', e.target.value)}
                      placeholder="https://instagram.com/username" 
                      className="w-full text-xs font-mono p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">TikTok URL</label>
                    <input 
                      type="text" 
                      value={barber.tiktok || ''} 
                      onChange={(e) => handleProfileFieldChange('tiktok', e.target.value)}
                      placeholder="https://tiktok.com/@username" 
                      className="w-full text-xs font-mono p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                </div>
              </div>

              {/* Custom Bio Buttons */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#171717]">Tombol Tautan Kustom</h2>
                    <p className="text-xs text-neutral-500">Tambahkan link ke Google Maps, Tokopedia pomade, atau YouTube.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddLinkOpen(true)}
                    className="px-3.5 py-2 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tambah Link</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(barber.customLinks || []).length === 0 ? (
                    <div className="p-8 text-center bg-neutral-50 rounded-xl border border-dashed border-neutral-300 text-neutral-500">
                      <p className="text-xs font-semibold">Belum ada tautan kustom</p>
                      <p className="text-[11px] text-neutral-400 mt-0.5">Tambahkan tautan Google Maps, link WhatsApp, atau katalog produk.</p>
                    </div>
                  ) : (
                    (barber.customLinks || []).map((link) => (
                      <div key={link.id} className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 flex items-center justify-between gap-3">
                        <div className="flex-1 truncate">
                          <span className="font-semibold text-xs text-[#171717] block truncate">{link.title}</span>
                          <span className="font-mono text-[10px] text-neutral-400 block truncate">{link.url}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleBarberCustomLink(barber.id, link.id)}
                            className={`text-[10px] font-semibold px-2 py-1 rounded ${
                              link.active ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-600'
                            }`}
                          >
                            {link.active ? 'Aktif' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteBarberCustomLink(barber.id, link.id)}
                            className="p-1.5 text-neutral-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB 6: DESAIN & TEMA WARNA                 */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'design' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-6">
                <div>
                  <div className="flex items-center gap-2">
                    <Palette className="w-5 h-5 text-[#285844]" />
                    <h2 className="font-display font-bold text-base text-[#171717]">Pilihan Tema Visual Profil</h2>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    Pilih tema favoritmu untuk pengalaman yang lebih personal! Perubahan langsung tampil seketika di ponsel pratinjau.
                  </p>
                </div>

                {/* ─── GROUP 1: 5 TEMA UTAMA E-CUKUR (SESUAI GAMBAR 1) ─── */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-700 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#285844]" />
                      5 Tema Tampilan Profil (Koleksi Resmi E-Cukur)
                    </span>
                    <span className="text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                      Rekomendasi Utama
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {[
                      {
                        id: 'light',
                        title: 'Light Mode',
                        tagline: 'Bersih, modern, dan mudah dibaca',
                        desc: 'Tampilan putih bersih minimalis dengan kontras optimal dan aksen hijau signature.',
                        previewBg: 'bg-[#F8FAFC]',
                        cardBg: 'bg-white',
                        accentDot: 'bg-[#285844]',
                        accentText: 'Emerald Green',
                        isDark: false,
                        aliases: ['forest', 'light']
                      },
                      {
                        id: 'dark',
                        title: 'Dark Mode',
                        tagline: 'Elegan & nyaman di mata',
                        desc: 'Nuansa gelap premium modern lounge dengan tombol hijau mint yang menyala kontras.',
                        previewBg: 'bg-[#0f1115]',
                        cardBg: 'bg-[#181a1f]',
                        accentDot: 'bg-[#10B981]',
                        accentText: 'Mint Glow',
                        isDark: true,
                        aliases: ['charcoal', 'dark']
                      },
                      {
                        id: 'pink',
                        title: 'Pink Theme',
                        tagline: 'Feminin & modern untuk tampilan fresh',
                        desc: 'Nuansa blush pastel segar dipadu aksen ruby berry yang ramah dan menawan.',
                        previewBg: 'bg-[#FDF2F4]',
                        cardBg: 'bg-[#FFF8F9]',
                        accentDot: 'bg-[#BE185D]',
                        accentText: 'Ruby Berry',
                        isDark: false,
                        aliases: ['pink']
                      },
                      {
                        id: 'green',
                        title: 'Green Theme',
                        tagline: 'Natural & premium dengan kesan elegan',
                        desc: 'Nuansa olive forest dan deep moss night yang maskulin, natural, dan berkarakter.',
                        previewBg: 'bg-[#121E17]',
                        cardBg: 'bg-[#18271E]',
                        accentDot: 'bg-[#84A98C]',
                        accentText: 'Sage Forest',
                        isDark: true,
                        aliases: ['green']
                      },
                      {
                        id: 'premium',
                        title: 'Premium Theme',
                        tagline: 'Mewah & berkelas untuk kesan profesional',
                        desc: 'Obsidian black dipadu gradasi emas champagne eksklusif untuk barbershop papan atas.',
                        previewBg: 'bg-[#0B0B0C]',
                        cardBg: 'bg-[#131315]',
                        accentDot: 'bg-gradient-to-r from-amber-400 to-amber-600',
                        accentText: 'Gold Metallic',
                        isDark: true,
                        aliases: ['premium']
                      }
                    ].map((thm) => {
                      const curTheme = (barber.theme || 'light').toLowerCase();
                      const isSelected = curTheme === thm.id || thm.aliases.includes(curTheme);

                      return (
                        <button
                          key={thm.id}
                          type="button"
                          onClick={() => handleProfileFieldChange('theme', thm.id)}
                          className={`p-3.5 rounded-2xl border-2 text-left transition-all relative overflow-hidden group flex flex-col justify-between cursor-pointer ${
                            isSelected 
                              ? 'border-[#285844] shadow-md ring-2 ring-[#285844]/20 bg-emerald-50/20' 
                              : 'border-neutral-200 hover:border-neutral-300 bg-white'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full border border-neutral-300/60 flex items-center justify-center p-0.5 shadow-2xs">
                                  <span className={`w-full h-full rounded-full ${thm.accentDot}`} />
                                </div>
                                <h4 className="font-display font-bold text-sm text-[#171717]">{thm.title}</h4>
                              </div>
                              {isSelected && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#285844] text-white shadow-2xs">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>Aktif</span>
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-semibold text-neutral-800 mb-1 leading-snug">{thm.tagline}</p>
                            <p className="text-[11px] text-neutral-500 leading-relaxed mb-3">{thm.desc}</p>
                          </div>

                          {/* Mini Visual Palette Swatch */}
                          <div className={`w-full p-2 rounded-xl border border-neutral-200/60 ${thm.previewBg} flex items-center justify-between`}>
                            <div className="flex items-center gap-1.5">
                              <div className={`w-4 h-4 rounded-md ${thm.cardBg} border border-neutral-300/50 shadow-3xs`} />
                              <span className={`text-[10px] font-mono font-medium ${thm.isDark ? 'text-neutral-300' : 'text-neutral-600'}`}>
                                {thm.accentText}
                              </span>
                            </div>
                            <div className={`px-2 py-0.5 rounded-md text-[9px] font-bold ${thm.accentDot} ${thm.isDark ? 'text-neutral-950' : 'text-white'}`}>
                              Tombol
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ─── GROUP 2: 5 TEMA EDITORIAL & STUDIO .BARB (SESUAI GAMBAR 2) ─── */}
                <div className="space-y-3 pt-4 border-t border-neutral-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-700 flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-neutral-600" />
                      5 Tema Eksklusif .barb (Gaya Studio & Editorial)
                    </span>
                    <span className="text-[10.5px] font-semibold text-neutral-700 bg-neutral-100 px-2.5 py-0.5 rounded-full border border-neutral-200">
                      Gaya Estetik
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {[
                      {
                        id: 'editorial',
                        title: 'Editorial Theme',
                        tagline: 'Elegan & berkelas dengan sentuhan klasik',
                        desc: 'Tipografi majalah mode dengan warm linen parchment dan kontras arang tegas.',
                        previewBg: 'bg-[#F5EFEB]',
                        cardBg: 'bg-[#FAF7F2]',
                        accentDot: 'bg-[#24201D]',
                        accentText: 'Espresso',
                        isDark: false,
                        aliases: ['editorial', 'monochrome']
                      },
                      {
                        id: 'clay',
                        title: 'Warm Clay Theme',
                        tagline: 'Hangat, nyaman, dan penuh karakter',
                        desc: 'Nuansa terakota hangat dan krem tanah liat yang estetik serta bersahabat.',
                        previewBg: 'bg-[#F8EFE9]',
                        cardBg: 'bg-[#FFF9F5]',
                        accentDot: 'bg-[#C86D51]',
                        accentText: 'Terracotta',
                        isDark: false,
                        aliases: ['clay', 'asgar']
                      },
                      {
                        id: 'modern_blue',
                        title: 'Modern Blue Theme',
                        tagline: 'Profesional, modern, dan minimalis',
                        desc: 'Nuansa cool navy slate dan baja dingin yang rapi, modern, dan terpercaya.',
                        previewBg: 'bg-[#EFF4F9]',
                        cardBg: 'bg-white',
                        accentDot: 'bg-[#1E293B]',
                        accentText: 'Navy Slate',
                        isDark: false,
                        aliases: ['modern_blue']
                      },
                      {
                        id: 'vintage',
                        title: 'Vintage Theme',
                        tagline: 'Klasik, autentik, dan timeless',
                        desc: 'Sentuhan nostalgia barbershop era 70-an dengan zaitun pudar dan kertas tua.',
                        previewBg: 'bg-[#EBE6DB]',
                        cardBg: 'bg-[#F5F2EB]',
                        accentDot: 'bg-[#3E4F3E]',
                        accentText: 'Vintage Moss',
                        isDark: false,
                        aliases: ['vintage']
                      },
                      {
                        id: 'sporty',
                        title: 'Sporty Theme',
                        tagline: 'Dinamis, modern, dan penuh energi',
                        desc: 'Kontras ekstrem cyber black dengan aksen hijau neon lime berkecepatan tinggi.',
                        previewBg: 'bg-[#080B12]',
                        cardBg: 'bg-[#101624]',
                        accentDot: 'bg-[#84CC16]',
                        accentText: 'Neon Lime',
                        isDark: true,
                        aliases: ['sporty']
                      }
                    ].map((thm) => {
                      const curTheme = (barber.theme || 'light').toLowerCase();
                      const isSelected = curTheme === thm.id || thm.aliases.includes(curTheme);

                      return (
                        <button
                          key={thm.id}
                          type="button"
                          onClick={() => handleProfileFieldChange('theme', thm.id)}
                          className={`p-3.5 rounded-2xl border-2 text-left transition-all relative overflow-hidden group flex flex-col justify-between cursor-pointer ${
                            isSelected 
                              ? 'border-[#285844] shadow-md ring-2 ring-[#285844]/20 bg-emerald-50/20' 
                              : 'border-neutral-200 hover:border-neutral-300 bg-white'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full border border-neutral-300/60 flex items-center justify-center p-0.5 shadow-2xs">
                                  <span className={`w-full h-full rounded-full ${thm.accentDot}`} />
                                </div>
                                <h4 className="font-display font-bold text-sm text-[#171717]">{thm.title}</h4>
                              </div>
                              {isSelected && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#285844] text-white shadow-2xs">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>Aktif</span>
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-semibold text-neutral-800 mb-1 leading-snug">{thm.tagline}</p>
                            <p className="text-[11px] text-neutral-500 leading-relaxed mb-3">{thm.desc}</p>
                          </div>

                          {/* Mini Visual Palette Swatch */}
                          <div className={`w-full p-2 rounded-xl border border-neutral-200/60 ${thm.previewBg} flex items-center justify-between`}>
                            <div className="flex items-center gap-1.5">
                              <div className={`w-4 h-4 rounded-md ${thm.cardBg} border border-neutral-300/50 shadow-3xs`} />
                              <span className={`text-[10px] font-mono font-medium ${thm.isDark ? 'text-neutral-300' : 'text-neutral-600'}`}>
                                {thm.accentText}
                              </span>
                            </div>
                            <div className={`px-2 py-0.5 rounded-md text-[9px] font-bold ${thm.accentDot} ${thm.isDark ? 'text-neutral-950' : 'text-white'}`}>
                              Tombol
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
                    {/* ══════════════════════════════════════════ */}
                    {/* ══════════════════════════════════════════ */}
          {/* TAB 7: STATISTIK & FINANSIAL TERPADU        */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'stats' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              <div className="border-b border-neutral-200 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-xl text-[#171717] flex items-center gap-2">
                    <BarChart2 className="w-5 h-5 text-[#285844]" />
                    <span>Pusat Statistik & Finansial</span>
                  </h2>
                  <p className="text-xs text-neutral-500">
                    Laporan terpadu seluruh pendapatan dari booking layanan cukur dan tip kopi pelanggan.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportPDF}
                    className="px-3.5 py-2 bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                    title="Cetak atau simpan laporan keuangan lengkap sebagai PDF"
                  >
                    <Printer className="w-3.5 h-3.5 text-neutral-500" />
                    <span>Laporan PDF</span>
                  </button>
                </div>
              </div>

              {/* Segmented Filter Periode Waktu Laporan Statistik */}
              <div className="bg-white p-3 rounded-2xl border border-neutral-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-neutral-900 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#285844]" />
                    <span>Filter Laporan:</span>
                  </span>
                  <span className="text-neutral-400">•</span>
                  <span className="font-semibold text-emerald-800">
                    {PERIOD_OPTIONS.find(p => p.id === statsFilterPeriod)?.label}
                  </span>
                </div>
                <div className="p-1 bg-neutral-100 rounded-xl flex items-center gap-1 overflow-x-auto hide-scrollbar">
                  {PERIOD_OPTIONS.map((p) => {
                    const isSelected = statsFilterPeriod === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setStatsFilterPeriod(p.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'bg-white text-neutral-900 shadow-2xs'
                            : 'text-neutral-500 hover:text-neutral-900'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* NOTIFIKASI STATUS PENARIKAN DANA (PAYOUT NOTIFICATION ALERTS) */}
              {latestRejectedWd && (
                <div className="bg-rose-50 border border-rose-200/90 rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-3 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                      <AlertCircle className="w-5 h-5 text-rose-600" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-display font-bold text-xs sm:text-sm text-rose-900">
                          Pemberitahuan: Pengajuan Penarikan Saldo Ditolak oleh Admin
                        </h4>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-rose-200/60 text-rose-800 rounded-md">
                          {latestRejectedWd.referenceId || 'TRX-WD'}
                        </span>
                      </div>
                      <p className="text-xs text-rose-800 leading-relaxed">
                        Pengajuan penarikan dana sebesar <strong>{formatRupiah(latestRejectedWd.amount)}</strong> ditolak oleh Admin dengan alasan: <span className="font-semibold underline">"{latestRejectedWd.rejectReason || 'Data rekening tidak sesuai'}"</span>.
                      </p>
                      <p className="text-[11px] text-rose-700 font-semibold">
                        ✓ Saldo sebesar {formatRupiah(latestRejectedWd.amount)} telah otomatis dikembalikan utuh ke saldo dompet Anda.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDismissPayoutNotif(latestRejectedWd)}
                    className="px-2.5 py-1 text-rose-700 hover:text-rose-900 hover:bg-rose-100/60 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0"
                    title="Tutup pemberitahuan ini"
                  >
                    Tutup
                  </button>
                </div>
              )}

              {latestCompletedWd && (
                <div className="bg-emerald-50 border border-emerald-200/90 rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-3 shadow-2xs">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-display font-bold text-xs sm:text-sm text-emerald-900">
                          Pencairan Saldo Berhasil Ditransfer oleh Admin! 🎉
                        </h4>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-emerald-200/60 text-emerald-800 rounded-md">
                          {latestCompletedWd.referenceId || 'TRX-WD'}
                        </span>
                      </div>
                      <p className="text-xs text-emerald-800 leading-relaxed">
                        Dana penarikan sebesar <strong>{formatRupiah(latestCompletedWd.amount)}</strong> telah selesai diproses dan berhasil ditransfer ke rekening <strong>{latestCompletedWd.bankName} - {latestCompletedWd.accountNumber} ({latestCompletedWd.accountHolder})</strong>.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDismissPayoutNotif(latestCompletedWd)}
                    className="px-2.5 py-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-100/60 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0"
                    title="Tutup pemberitahuan ini"
                  >
                    Tutup
                  </button>
                </div>
              )}

              {latestPendingWd && (
                <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-4 flex items-start gap-3 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4 text-amber-700 animate-pulse" />
                  </div>
                  <div className="space-y-0.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-display font-bold text-xs text-amber-900">
                        Pengajuan Penarikan Saldo Sedang Menunggu Transfer Admin
                      </h4>
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 bg-amber-200/60 text-amber-800 rounded">
                        {latestPendingWd.referenceId || 'TRX-WD'}
                      </span>
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      Penarikan sebesar <strong>{formatRupiah(latestPendingWd.amount)}</strong> ke <strong>{latestPendingWd.bankName} - {latestPendingWd.accountNumber}</strong> sedang dalam antrean verifikasi dan transfer oleh Admin.
                    </p>
                  </div>
                </div>
              )}

              {/* 1. HERO CARD: SALDO DOMPET & TOTAL OMSET (ELEGANT LIGHT FINTECH THEME) */}
              <div className="bg-white p-6 sm:p-7 rounded-2xl border border-neutral-200/90 shadow-sm relative overflow-hidden space-y-6">
                {/* Top Subtle Brand Gradient Line */}
                <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#285844] via-emerald-500 to-amber-500" />
                
                {/* Ambient Soft Mesh Glow */}
                <div className="absolute -right-20 -top-20 w-64 h-64 bg-emerald-50/60 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -left-20 -bottom-20 w-64 h-64 bg-amber-50/40 rounded-full blur-3xl pointer-events-none" />

                <div className="relative space-y-4 pb-6 border-b border-neutral-100">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    {/* KIRI: SALDO BISA DITARIK */}
                    <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-emerald-50/40 border border-emerald-200/70 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-900 border border-emerald-200 text-[11px] font-bold">
                            <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Saldo Bisa Ditarik</span>
                          </span>
                          <span className="text-[11px] text-emerald-800/80 font-medium">Sudah Settled (H+1)</span>
                        </div>

                        <div className="flex items-baseline gap-2 pt-1">
                          <h1 className="font-display font-black text-3xl sm:text-4xl text-[#171717] tracking-tight">
                            {formatRupiah(availableBalance)}
                          </h1>
                        </div>
                        <p className="text-xs text-neutral-600 leading-relaxed">
                          Omset QRIS &amp; Tip dari hari sebelumnya yang sudah melewati H+1 dikurangi total penarikan. Uang tunai Walk-In langsung kamu pegang di tempat.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={handleOpenWithdrawModal}
                          disabled={availableBalance < minWithdrawalLimit}
                          className={`px-5 py-3 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm ${
                            availableBalance >= minWithdrawalLimit
                              ? 'bg-[#285844] hover:bg-[#1E4334] text-white cursor-pointer active:scale-95 shadow-emerald-900/10'
                              : 'bg-white text-neutral-400 border border-neutral-200 cursor-not-allowed'
                          }`}
                        >
                          <ArrowDownToLine className="w-4 h-4" />
                          <span>
                            {availableBalance >= minWithdrawalLimit
                              ? 'Tarik Saldo Sekarang'
                              : `Min. Tarik ${formatRupiah(minWithdrawalLimit)}`}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* KANAN: SALDO SETTLEMENT H+1 (CAIR BESOK) */}
                    <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-amber-50/40 border border-amber-200/80 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100/90 text-amber-900 border border-amber-200 text-[11px] font-bold">
                            <Clock className="w-3.5 h-3.5 text-amber-700" />
                            <span>Saldo Settlement (H+1)</span>
                          </span>
                          <span className="text-[11px] text-amber-800/80 font-medium">Cair Besok</span>
                        </div>
                        <div className="font-display font-black text-2xl sm:text-3xl text-amber-950 tracking-tight pt-1">
                          {formatRupiah(settlementBalance)}
                        </div>
                        <p className="text-[11px] text-amber-900/75 leading-snug">
                          Dana QRIS &amp; Tip yang lunas hari ini akan otomatis pindah ke <strong>Saldo Bisa Ditarik</strong> besok (H+1).
                        </p>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-amber-200/70 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-amber-900/80">Booking &amp; Walk-In QRIS hari ini</span>
                          <span className="font-mono font-bold text-amber-950">{formatRupiah(todayQrisBookingRevenue)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-amber-900/80">Tip kopi hari ini</span>
                          <span className="font-mono font-bold text-amber-950">{formatRupiah(todayTipRevenue)}</span>
                        </div>
                        {pendingWithdrawalAmount > 0 && (
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-amber-200/50">
                            <span className="text-amber-900/80">Penarikan diproses admin</span>
                            <span className="font-mono font-bold text-amber-950">{formatRupiah(pendingWithdrawalAmount)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-neutral-700">Total Omset Bisnis ({PERIOD_OPTIONS.find(p => p.id === statsFilterPeriod)?.label}):</span>
                      <span className="font-mono font-bold text-emerald-800">{formatRupiah(statsCombinedRevenue)}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-neutral-500">
                      <span>• Tunai di Tempat:</span>
                      <span className="font-mono font-semibold text-neutral-700">{formatRupiah(statsCashRevenue)}</span>
                      <span>| QRIS Lunas:</span>
                      <span className="font-mono font-semibold text-emerald-700">{formatRupiah(statsQrisRevenue)}</span>
                    </div>
                  </div>
                </div>

                {/* 3 Sumber Rincian Pendapatan (Color Coded & Modern) */}
                <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {/* Omset Booking */}
                  <div className="bg-gradient-to-br from-emerald-50/70 to-emerald-50/20 p-4 rounded-xl border border-emerald-100 hover:border-emerald-200 transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                        <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <Scissors className="w-3.5 h-3.5" />
                        </span>
                        <span>Omset Layanan</span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100/80 text-emerald-800">
                        {PERIOD_OPTIONS.find(p => p.id === statsFilterPeriod)?.label}
                      </span>
                    </div>
                    <div className="font-display font-extrabold text-xl text-[#171717]">
                      {formatRupiah(statsBookingRevenue)}
                    </div>
                    <span className="text-[11px] text-emerald-700/80 font-medium mt-1 block">
                      {statsOnlineCount} online • {statsWalkInCount} walk-in
                    </span>
                  </div>

                  {/* Total Tip Kopi */}
                  <div className="bg-gradient-to-br from-amber-50/70 to-amber-50/20 p-4 rounded-xl border border-amber-100 hover:border-amber-200 transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                        <span className="w-6 h-6 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                          <Coffee className="w-3.5 h-3.5" />
                        </span>
                        <span>Total Tip Kopi</span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100/80 text-amber-800">
                        {PERIOD_OPTIONS.find(p => p.id === statsFilterPeriod)?.label}
                      </span>
                    </div>
                    <div className="font-display font-extrabold text-xl text-amber-900">
                      {formatRupiah(statsTipRevenue)}
                    </div>
                    <span className="text-[11px] text-amber-700/80 font-medium mt-1 block">
                      {statsTipsList.length} apresiasi pelanggan
                    </span>
                  </div>

                  {/* Sudah Dicairkan */}
                  <div className="bg-gradient-to-br from-neutral-50 to-neutral-50/40 p-4 rounded-xl border border-neutral-200/80 hover:border-neutral-300 transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-700">
                        <span className="w-6 h-6 rounded-lg bg-neutral-200/80 text-neutral-700 flex items-center justify-center shrink-0">
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                        </span>
                        <span>Sudah Dicairkan</span>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600">
                        Payout
                      </span>
                    </div>
                    <div className="font-display font-extrabold text-xl text-neutral-900">
                      {formatRupiah(totalWithdrawn)}
                    </div>
                    <span className="text-[11px] text-neutral-500 font-medium mt-1 block">
                      {(barber?.withdrawalsHistory || []).length} kali penarikan dana
                    </span>
                  </div>
                </div>
              </div>

              {/* 1B. REKAP KEPALA & OMSET PER CAPSTER (KHUSUS BARBER STUDIO DENGAN TIM) */}
              {isBarberPlan && capsterPerformanceStats.length > 0 && (
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                    <div>
                      <h3 className="font-display font-bold text-sm text-[#171717] flex items-center gap-2">
                        <Users className="w-4 h-4 text-[#285844]" />
                        <span>Rekap Kepala & Omset per Capster</span>
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Jumlah pelanggan dilayani (Online + Walk-In) dan total omset masing-masing capster pada periode{' '}
                        <strong>{PERIOD_OPTIONS.find(p => p.id === statsFilterPeriod)?.label}</strong>.
                      </p>
                    </div>
                    <span className="text-xs font-mono font-bold px-2.5 py-1 bg-[#D9E5DC]/70 text-[#285844] rounded-lg shrink-0">
                      Total: {statsPaidBookings.length} Kepala
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {capsterPerformanceStats.map((cap, idx) => {
                      const maxHeads = Math.max(1, ...capsterPerformanceStats.map(c => c.totalHeads));
                      const pct = Math.round((cap.totalHeads / maxHeads) * 100);

                      return (
                        <div
                          key={cap.id}
                          className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/40 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-6 h-6 rounded-full bg-[#285844] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-[#171717] truncate">{cap.name}</div>
                                {cap.specialty && (
                                  <div className="text-[10px] text-neutral-400 truncate">{cap.specialty}</div>
                                )}
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-extrabold whitespace-nowrap">
                              {cap.totalHeads} Kepala
                            </span>
                          </div>

                          <div className="w-full h-1.5 bg-neutral-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#285844] rounded-full transition-all"
                              style={{ width: `${cap.totalHeads === 0 ? 0 : Math.max(6, pct)}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-neutral-500">
                              {cap.onlineHeads} Online • {cap.walkInHeads} Walk-In
                            </span>
                            <span className="font-mono font-bold text-[#171717]">
                              {formatRupiah(cap.revenue)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. REKENING PENCAIRAN DEFAULT CARD */}
              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#171717] flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-neutral-700" />
                      <span>Rekening Tujuan Pencairan Saldo</span>
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Rekening bank atau e-wallet utama kamu untuk menerima transfer hasil penarikan saldo.
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1 bg-neutral-100 text-neutral-800 rounded-lg">
                    {barber?.payoutAccount?.bankName || 'BCA'} • {barber?.payoutAccount?.accountNumber || 'Belum diisi'}
                  </span>
                </div>

                <form onSubmit={handleSavePayoutAccount} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="text-xs font-semibold text-neutral-700 block mb-1">
                        Bank / E-Wallet Tujuan
                      </label>
                      <select 
                        value={withdrawBank}
                        onChange={(e) => setWithdrawBank(e.target.value)}
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-medium focus:border-neutral-900 focus:bg-white outline-none cursor-pointer"
                      >
                        <optgroup label="Bank Transfer">
                          <option value="BCA">BCA</option>
                          <option value="Mandiri">Bank Mandiri</option>
                          <option value="BRI">Bank BRI</option>
                          <option value="BNI">Bank BNI</option>
                          <option value="Bank Jago">Bank Jago</option>
                          <option value="SeaBank">SeaBank</option>
                          <option value="CIMB Niaga">CIMB Niaga</option>
                        </optgroup>
                        <optgroup label="E-Wallet">
                          <option value="GoPay">GoPay</option>
                          <option value="DANA">DANA</option>
                          <option value="OVO">OVO</option>
                          <option value="ShopeePay">ShopeePay</option>
                        </optgroup>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-neutral-700 block mb-1">
                        Nomor Rekening / No. HP
                      </label>
                      <input 
                        type="text" 
                        value={withdrawAccNumber}
                        onChange={(e) => setWithdrawAccNumber(e.target.value)}
                        placeholder="Contoh: 8271928192"
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-mono font-medium focus:border-neutral-900 focus:bg-white outline-none"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-neutral-700 block mb-1">
                        Atas Nama Pemilik Rekening
                      </label>
                      <input 
                        type="text" 
                        value={withdrawAccHolder}
                        onChange={(e) => setWithdrawAccHolder(e.target.value)}
                        placeholder="Nama lengkap di rekening"
                        className="w-full px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-medium focus:border-neutral-900 focus:bg-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors shadow-sm"
                    >
                      Simpan Rekening Pencairan
                    </button>
                  </div>
                </form>
              </div>

              {/* 3. RIWAYAT PENARIKAN DANA (WITHDRAWALS LEDGER) */}
              {(barber?.withdrawalsHistory || []).length > 0 && (
                <div className="bg-white p-5 sm:p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                    <div>
                      <h3 className="font-display font-bold text-sm text-[#171717] flex items-center gap-2">
                        <ArrowDownToLine className="w-4 h-4 text-neutral-700" />
                        <span>Riwayat Penarikan Dana</span>
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        Catatan pencairan dana dari saldo platform ke rekening pribadi kamu.
                      </p>
                    </div>
                    <span className="text-xs font-mono font-semibold px-2.5 py-1 bg-neutral-100 text-neutral-700 rounded-lg">
                      {(barber?.withdrawalsHistory || []).length} Penarikan
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 text-neutral-500 text-[11px]">
                          <th className="py-2.5 px-3 font-semibold">Ref ID</th>
                          <th className="py-2.5 px-3 font-semibold">Nominal</th>
                          <th className="py-2.5 px-3 font-semibold">Rekening Tujuan</th>
                          <th className="py-2.5 px-3 font-semibold">Status</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Tanggal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {(barber?.withdrawalsHistory || []).map((wd) => (
                          <tr key={wd.id} className="hover:bg-neutral-50/70 transition-colors">
                            <td className="py-3 px-3 font-mono text-neutral-500 text-[11px]">
                              {wd.referenceId || wd.id}
                            </td>
                            <td className="py-3 px-3 font-bold text-neutral-900 font-mono">
                              -{formatRupiah(wd.amount)}
                            </td>
                            <td className="py-3 px-3 text-neutral-600">
                              {wd.bankName} - {wd.accountNumber} ({wd.accountHolder})
                            </td>
                            <td className="py-3 px-3">
                              {wd.status === 'Berhasil Ditransfer' || wd.status === 'Selesai' ? (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Berhasil Ditransfer</span>
                                </span>
                              ) : wd.status === 'Ditolak / Dibatalkan' || wd.status === 'Ditolak' ? (
                                <div className="space-y-0.5">
                                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200 inline-flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3 text-rose-600" />
                                    <span>Ditolak Admin</span>
                                  </span>
                                  {wd.rejectReason && (
                                    <p className="text-[10px] text-rose-600 font-medium italic mt-0.5 max-w-xs">
                                      Alasan: {wd.rejectReason}
                                    </p>
                                  )}
                                  <span className="text-[9px] text-neutral-400 block font-medium">Saldo telah dikembalikan</span>
                                </div>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-amber-600 animate-pulse" />
                                  <span>Menunggu Transfer Admin</span>
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-neutral-400 font-mono text-right text-[11px]">
                              {formatLedgerDate(wd.date)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 4. METRICS GRID */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-neutral-200/90 hover:border-neutral-300 shadow-2xs hover:shadow-xs transition-all space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-neutral-500 font-semibold">
                      Total Reservasi ({PERIOD_OPTIONS.find(p => p.id === statsFilterPeriod)?.label})
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center">
                      <Calendar className="w-3.5 h-3.5 text-[#285844]" />
                    </span>
                  </div>
                  <div className="font-display font-extrabold text-3xl text-[#171717]">
                    {statsBookings.length}
                  </div>
                  <span className="text-[11px] text-neutral-500 font-medium block">
                    <span className="text-emerald-700 font-bold">{statsPaidBookings.length}</span> terbayar • {statsBookings.length - statsPaidBookings.length} menunggu
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-neutral-200/90 hover:border-neutral-300 shadow-2xs hover:shadow-xs transition-all space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-neutral-500 font-semibold">
                      Rata-rata Pesanan ({PERIOD_OPTIONS.find(p => p.id === statsFilterPeriod)?.label})
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center">
                      <TrendingUp className="w-3.5 h-3.5 text-[#285844]" />
                    </span>
                  </div>
                  <div className="font-display font-extrabold text-2xl text-[#285844]">
                    {formatRupiah(statsPaidBookings.length > 0 ? Math.round(statsBookingRevenue / statsPaidBookings.length) : 0)}
                  </div>
                  <span className="text-[11px] text-neutral-500 font-medium block">
                    per transaksi reservasi cukur
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-neutral-200/90 hover:border-neutral-300 shadow-2xs hover:shadow-xs transition-all space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-neutral-500 font-semibold">
                      Layanan Terpopuler
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    </span>
                  </div>
                  <div className="font-display font-bold text-base text-[#171717] truncate">
                    {(() => {
                      const counts = {};
                      barberBookings.forEach(b => {
                        const name = b.serviceName || 'Layanan';
                        counts[name] = (counts[name] || 0) + 1;
                      });
                      const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
                      return top || (barber.services?.[0]?.name || 'Belum ada pesanan');
                    })()}
                  </div>
                  <span className="text-[11px] text-neutral-500 font-medium block">
                    Paling sering dipilih pelanggan
                  </span>
                </div>
              </div>

              {/* 5. REALTIME 7-DAY BOOKINGS DISTRIBUTION */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display font-bold text-sm text-[#171717]">Aktivitas Reservasi (7 Hari Terakhir)</h3>
                  <span className="text-xs font-mono text-neutral-500">Realtime Database</span>
                </div>

                {barberBookings.length > 0 ? (
                  <div className="h-40 flex items-end justify-between gap-2 pt-6">
                    {weeklyChartData.last7.map((bar, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-2">
                        <span className="text-[10px] font-mono text-neutral-500">{bar.count}</span>
                        <div 
                          style={{ height: `${Math.max(12, (bar.count / weeklyChartData.maxVal) * 100)}%` }}
                          className={`w-full max-w-[36px] rounded-t-lg transition-all ${
                            bar.count > 0 ? 'bg-gradient-to-t from-[#285844] to-emerald-500 hover:to-emerald-400' : 'bg-neutral-200/80'
                          }`}
                        />
                        <span className="text-[11px] font-semibold text-neutral-600">{bar.day}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-12 text-center text-neutral-400">
                    <p className="text-sm font-medium">Belum ada aktivitas reservasi dalam 7 hari terakhir.</p>
                    <p className="text-xs text-neutral-400 mt-1">Grafik aktivitas akan otomatis terbentuk seiring masuknya pesanan via link bio Anda.</p>
                  </div>
                )}
              </div>

              {/* 6. GABUNGAN RIWAYAT TRANSAKSI TERAKHIR (BOOKING & TIP) */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#171717] flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-neutral-700" />
                      <span>Aliran Transaksi Terkini (Online, Walk-In & Tip)</span>
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Catatan gabungan seluruh pembayaran layanan (QRIS & Tunai) dan tip kopi pelanggan.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold px-2.5 py-1 bg-neutral-100 text-neutral-700 rounded-lg">
                    {combinedRecentTransactions.length} Transaksi Terakhir
                  </span>
                </div>

                {combinedRecentTransactions.length === 0 ? (
                  <div className="py-10 text-center text-neutral-400">
                    <Receipt className="w-7 h-7 mx-auto mb-2 opacity-40 text-neutral-500" />
                    <p className="text-xs font-medium text-neutral-600">Belum ada transaksi yang terverifikasi</p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      Transaksi booking dan tip yang berhasil akan otomatis muncul di sini.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 text-neutral-500 text-[11px]">
                          <th className="py-2.5 px-3 font-semibold">Sumber & Metode</th>
                          <th className="py-2.5 px-3 font-semibold">Deskripsi Layanan / Paket</th>
                          <th className="py-2.5 px-3 font-semibold">Pelanggan</th>
                          <th className="py-2.5 px-3 font-semibold">Nominal</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {combinedRecentTransactions.map((tx) => (
                          <tr key={tx.id} className="hover:bg-neutral-50/70 transition-colors">
                            <td className="py-3 px-3">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border ${
                                  tx.source === 'Walk-In'
                                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                    : tx.type === 'BOOKING'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}>
                                  {tx.badge}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  tx.paymentMethod === 'QRIS'
                                    ? 'bg-neutral-100 text-neutral-700'
                                    : 'bg-amber-50 text-amber-800'
                                }`}>
                                  {tx.paymentMethod || 'QRIS'}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-medium text-neutral-900">
                              {tx.title}
                            </td>
                            <td className="py-3 px-3 text-neutral-600">
                              {tx.customerName}
                            </td>
                            <td className="py-3 px-3 font-bold text-emerald-700 font-mono">
                              +{formatRupiah(tx.amount)}
                            </td>
                            <td className="py-3 px-3 text-neutral-400 font-mono text-right text-[11px]">
                              {formatLedgerDate(tx.date)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </motion.div>
          )}

          {/* ══════════════════════════════════════════ */}
          {/* TAB 8: CETAK & BAGIKAN QR CODE             */}
          {/* ══════════════════════════════════════════ */}
          {activeTab === 'qrcode' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              
              <div className="bg-white p-6 sm:p-8 rounded-2xl border border-neutral-200 shadow-sm text-center max-w-md mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mx-auto mb-4">
                  <QrCode className="w-6 h-6" />
                </div>
                <h2 className="font-display font-black text-xl text-[#171717]">QR Code Siap Cetak</h2>
                <p className="text-xs text-neutral-500 mt-1 mb-6">
                  Cetak dan tempelkan QR Code ini di meja kasir atau cermin barber agar pelanggan langsung scan untuk pilih jam & booking.
                </p>

                {/* Simulated High-Res QR Placard (Terkrop Sempurna saat diunduh) */}
                <div ref={qrPlacardRef} className="p-6 bg-[#F7F6F2] rounded-2xl border-2 border-neutral-300 inline-block shadow-inner mb-6 text-center">
                  <div className="flex items-center justify-center gap-1.5 mb-3 text-xs font-bold font-display text-[#285844]">
                    <Scissors className="w-4 h-4" />
                    <span>{barber.name}</span>
                  </div>

                  {/* QR Code Graphic */}
                  <div className="w-44 h-44 bg-white p-3 rounded-xl border border-neutral-300 mx-auto shadow-sm flex items-center justify-center relative">
                    <img 
                      crossOrigin="anonymous"
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(publicUrl)}`} 
                      alt="QR Code" 
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <p className="font-mono text-[11px] text-[#171717] font-bold mt-3">
                    {appDomain}/{barber.slug || barber.id}
                  </p>
                  <p className="text-[10px] text-neutral-500 mt-0.5">Scan untuk Menu & Booking Jadwal</p>
                </div>

                {/* Tombol Unduh Format Gambar (PNG & JPG - Cropped Presisi) */}
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isDownloadingQr}
                      onClick={() => handleDownloadQr('png')}
                      className="py-3 px-3 bg-[#285844] hover:bg-[#1E4334] text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-98"
                      title="Unduh QR Code dalam format PNG transparan/tajam (terkrop presisi)"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isDownloadingQr ? 'Menyimpan...' : 'Unduh PNG'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isDownloadingQr}
                      onClick={() => handleDownloadQr('jpeg')}
                      className="py-3 px-3 bg-[#171717] hover:bg-neutral-800 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-98"
                      title="Unduh QR Code dalam format JPG (terkrop presisi siap cetak)"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isDownloadingQr ? 'Menyimpan...' : 'Unduh JPG'}</span>
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handlePrintQrPlacard}
                      className="flex-1 py-2.5 px-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl border border-neutral-300 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="flex-1 py-2.5 px-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl border border-neutral-300 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Tautan</span>
                    </button>
                  </div>
                </div>
              </div>

            </motion.div>
          )}

        </div>

        {/* ─── RIGHT COLUMN: STATIONARY LIVE SMARTPHONE PREVIEW (4 COLS) ─── */}
        <div className="hidden lg:flex lg:col-span-4 lg:h-full flex-col justify-center items-center py-2 select-none">
          
          <div className="w-[270px] xl:w-[285px] mb-2 flex items-center justify-between px-1 shrink-0">
            <span className="text-[11px] font-mono text-neutral-500 font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Phone Preview
            </span>
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-[#285844] font-semibold hover:underline flex items-center gap-1"
            >
              <span>Buka Tab Baru</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Smartphone Hardware Frame - Stationary & Never Scrolls With Page */}
          <div className="w-[270px] xl:w-[285px] bg-[#171717] rounded-[42px] p-2.5 shadow-2xl border-[3px] border-neutral-800 text-[#171717] relative shrink-0">
            
            {/* Phone Camera Notch & Ear Speaker */}
            <div className="w-20 h-3 bg-neutral-900 rounded-full mx-auto mb-1.5 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-neutral-800 mr-1.5" />
              <div className="w-6 h-0.5 rounded-full bg-neutral-800" />
            </div>

            {/* Inner Mobile Screen Content - Scrollable Inside Phone */}
            <div className="rounded-[32px] overflow-hidden border border-neutral-300/30 h-[440px] xl:h-[480px] 2xl:h-[520px] max-h-[calc(100vh-170px)] overflow-y-auto scrollbar-none shadow-inner bg-white relative">
              <BarberBioLink customBarber={previewBarber || barber} isPreview={true} />
            </div>

          </div>

        </div>

      </main>

      <button
        type="button"
        onClick={() => navigate('/barber/messages')}
        className="fixed md:hidden right-4 sm:right-6 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 inline-flex items-center gap-2 rounded-full bg-[#285844] px-4 py-3 text-sm font-semibold text-white shadow-[0_5px_0_#173829,0_10px_22px_rgba(40,88,68,0.3)] transition hover:-translate-y-0.5 hover:bg-[#1E4334] active:translate-y-0"
        aria-label={`Buka pesan${unreadChatCount > 0 ? `, ${unreadChatCount} belum dibaca` : ''}`}
      >
        <MessageCircle className="w-5 h-5" />
        <span>Pesan</span>
        {unreadChatCount > 0 && (
          <span className="min-w-5 h-5 px-1 rounded-full bg-white text-[#285844] text-[10px] font-bold flex items-center justify-center shadow-sm">
            {unreadChatCount > 99 ? '99+' : unreadChatCount}
          </span>
        )}
      </button>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MODAL: ADD / EDIT SERVICE ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {isAddServiceOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full max-h-[92vh] overflow-y-auto border border-neutral-200 shadow-2xl relative"
            >
              <button 
                onClick={() => setIsAddServiceOpen(false)}
                className="absolute top-5 right-5 p-2 text-neutral-400 hover:text-black rounded-full"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="font-display font-bold text-lg text-[#171717] mb-1">
                {editingServiceId ? 'Edit Layanan Cukur' : 'Tambah Layanan Baru'}
              </h3>
              <p className="text-xs text-neutral-500 mb-5">
                Masukkan detail nama treatment, tarif, dan estimasi waktu.
              </p>

              <form onSubmit={handleSaveService} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Nama Layanan</label>
                  <input 
                    type="text"
                    required
                    value={newServiceName}
                    onChange={(e) => setNewServiceName(e.target.value)}
                    placeholder="e.g. Classic Cut & Wash"
                    className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">Harga (Rp)</label>
                    <input 
                      type="number"
                      required
                      value={newServicePrice}
                      onChange={(e) => setNewServicePrice(e.target.value)}
                      placeholder="e.g. 50000"
                      className="w-full text-sm font-mono font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">Durasi</label>
                    <input 
                      type="text"
                      value={newServiceDuration}
                      onChange={(e) => setNewServiceDuration(e.target.value)}
                      placeholder="e.g. 45m"
                      className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1.5">Mode Layanan (POV Pelanggan)</label>
                  <div className="grid grid-cols-1 gap-2">
                    {SERVICE_MODES.map((m) => {
                      const active = newServiceMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setNewServiceMode(m.id)}
                          className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                            active
                              ? 'border-[#285844] bg-[#D9E5DC]/35 shadow-2xs'
                              : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300'
                          }`}
                        >
                          <div className={`w-4 h-4 rounded-full border-2 mt-0.5 shrink-0 flex items-center justify-center ${
                            active ? 'border-[#285844] bg-[#285844]' : 'border-neutral-300 bg-white'
                          }`}>
                            {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#171717]">{m.badge}</div>
                            <div className="text-[10.5px] text-neutral-500 leading-snug mt-0.5">{m.desc}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {(newServiceMode === 'home_service' || newServiceMode === 'hybrid') && !isValidCoords(barber?.features?.locationCoords) && (
                    <p className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
                      ⚠️ Jangan lupa tandai <strong>Titik Lokasi Barber / Basecamp</strong> di tab Profil &amp; Bio agar ongkir Home Service bisa dihitung otomatis.
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Tag Kategori (Opsional)</label>
                  <input 
                    type="text"
                    value={newServiceTag}
                    onChange={(e) => setNewServiceTag(e.target.value)}
                    placeholder="e.g. Best Seller, Trending, Hemat"
                    className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Deskripsi Singkat</label>
                  <textarea 
                    rows={2}
                    value={newServiceDesc}
                    onChange={(e) => setNewServiceDesc(e.target.value)}
                    placeholder="Penjelasan apa saja yang didapat pelanggan..."
                    className="w-full text-xs font-normal p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div className="flex items-center gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsAddServiceOpen(false)}
                    className="flex-1 py-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-[#285844] hover:bg-[#1E4334] text-white font-semibold text-xs rounded-xl shadow-sm"
                  >
                    {editingServiceId ? 'Simpan Perubahan' : 'Tambahkan Layanan'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MODAL: BUAT POSTINGAN FEED (INSTAGRAM STYLE) ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {isAddLookbookOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full border border-neutral-200 shadow-2xl relative my-8"
            >
              <button 
                onClick={() => {
                  setIsAddLookbookOpen(false);
                  setLookbookFile(null);
                  setLookbookCompressionStats(null);
                }}
                className="absolute top-5 right-5 p-2 text-neutral-400 hover:text-black rounded-full cursor-pointer transition-colors"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2.5 mb-1.5">
                <span className="p-2 rounded-xl bg-[#D9E5DC] text-[#285844]">
                  <Camera className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="font-display font-bold text-lg text-[#171717]">
                    Buat Postingan Feed
                  </h3>
                </div>
              </div>
              <p className="text-xs text-neutral-500 mb-4">
                Unggah foto untuk galeri feed & portofolio
              </p>

              {/* Hidden native file input */}
              <input 
                type="file"
                ref={lookbookFileInputRef}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleLookbookFileSelect(file);
                }}
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
              />

              <form onSubmit={handleSaveLookbook} className="space-y-4">
                {/* 1. PHOTO SELECTION ZONE */}
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1.5">
                    Foto Postingan
                  </label>

                  {newLookbookImg ? (
                    <div className="relative rounded-2xl border border-neutral-200 overflow-hidden bg-neutral-900 p-3 flex flex-col sm:flex-row items-center gap-4">
                      <div className="w-28 h-28 sm:w-24 sm:h-24 rounded-xl overflow-hidden shrink-0 bg-neutral-800 relative flex items-center justify-center">
                        <img 
                          src={newLookbookImg} 
                          alt="Preview" 
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0 text-white space-y-1.5">
                        <div className="flex items-center gap-1.5 text-emerald-400 font-semibold text-xs">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Foto Siap Diposting</span>
                        </div>

                        {lookbookCompressionStats && (
                          <div className="text-[11px] text-neutral-300 space-y-0.5">
                            <p className="font-mono">
                              {lookbookCompressionStats.originalFormatted} → <span className="text-emerald-300 font-bold">{lookbookCompressionStats.compressedFormatted}</span>
                              <span className="ml-1.5 px-1.5 py-0.5 bg-emerald-500/20 text-emerald-300 rounded font-bold text-[10px]">
                                Hemat {lookbookCompressionStats.savedPercent}%
                              </span>
                            </p>
                            <p className="text-[10px] text-neutral-400">
                              Dimensi: {lookbookCompressionStats.width} × {lookbookCompressionStats.height} px (Rasio asli terjaga)
                            </p>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => lookbookFileInputRef.current?.click()}
                          className="mt-1 text-xs text-neutral-300 hover:text-white underline cursor-pointer inline-block"
                        >
                          Ganti foto lain
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDraggingLookbook(true); }}
                      onDragLeave={() => setIsDraggingLookbook(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingLookbook(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleLookbookFileSelect(file);
                      }}
                      onClick={() => lookbookFileInputRef.current?.click()}
                      className={`p-6 rounded-2xl border-2 border-dashed text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                        isDraggingLookbook 
                          ? 'border-[#285844] bg-[#D9E5DC]/30 scale-[1.01]' 
                          : 'border-neutral-300 hover:border-[#285844] bg-neutral-50 hover:bg-neutral-50/50'
                      }`}
                    >
                      {isCompressingLookbook ? (
                        <div className="py-3 flex flex-col items-center">
                          <RefreshCw className="w-7 h-7 text-[#285844] animate-spin mb-2" />
                          <p className="text-xs font-semibold text-[#171717]">Mengoptimalkan gambar...</p>
                          <p className="text-[10px] text-neutral-400 mt-0.5">Menyesuaikan resolusi tanpa memotong proporsi</p>
                        </div>
                      ) : (
                        <>
                          <div className="w-12 h-12 rounded-full bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-2.5">
                            <Camera className="w-6 h-6" />
                          </div>
                          <p className="text-xs font-bold text-[#171717]">
                            Pilih foto dari galeri HP / Komputer atau seret ke sini
                          </p>
                          <p className="text-[11px] text-neutral-500 mt-1 max-w-xs leading-snug">
                            Mendukung JPG, PNG, atau WebP.
                          </p>
                          <div className="mt-3 inline-flex items-center gap-1 text-[10px] text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md font-medium border border-emerald-200">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Kompresi cerdas: Rasio aspek asli tidak dipotong</span>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. CAPTION INPUT (INSTAGRAM STYLE TEXTAREA) */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-neutral-700">
                      Caption Postingan
                    </label>
                  </div>
                  <textarea 
                    rows={3}
                    value={newLookbookTitle}
                    onChange={(e) => setNewLookbookTitle(e.target.value)}
                    placeholder="Tulis caption postinganmu..."
                    className="w-full text-xs font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844] resize-none leading-relaxed"
                  />
                </div>

                {/* 3. TAG CHIPS & CUSTOM HASHTAG */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-neutral-700">
                      Topik / Hashtag (Opsional)
                    </label>
                    {newLookbookTag && (
                      <button
                        type="button"
                        onClick={() => setNewLookbookTag('')}
                        className="text-[10px] text-neutral-400 hover:text-red-600 cursor-pointer"
                      >
                        Hapus tag
                      </button>
                    )}
                  </div>
                  
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {['Daily Vibe', 'Suasana Studio', 'Hasil Cukur', 'Grooming & Tools', 'Promo', 'Behind The Scene'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setNewLookbookTag(newLookbookTag === tag ? '' : tag)}
                        className={`px-2.5 py-1 text-[11px] rounded-lg font-medium transition-all cursor-pointer ${
                          newLookbookTag === tag 
                            ? 'bg-[#285844] text-white shadow-xs' 
                            : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                        }`}
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>

                  <input 
                    type="text"
                    value={newLookbookTag}
                    onChange={(e) => setNewLookbookTag(e.target.value)}
                    placeholder="e.g. #barberlife #weekend #chill (atau ketik tag sendiri)"
                    className="w-full text-xs font-medium p-2.5 bg-neutral-50 border border-neutral-200 rounded-lg outline-none focus:border-[#285844]"
                  />
                </div>

                {/* MODAL ACTION BUTTONS */}
                <div className="flex items-center gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddLookbookOpen(false);
                      setLookbookFile(null);
                      setLookbookCompressionStats(null);
                    }}
                    className="flex-1 py-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isUploadingPhoto || isCompressingLookbook || !newLookbookImg}
                    className="flex-1 py-3 bg-[#285844] hover:bg-[#1E4334] text-white font-semibold text-xs rounded-xl shadow-sm disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {isUploadingPhoto ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Memposting ke Feed...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Bagikan ke Feed</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MODAL: ADD CUSTOM LINK ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {isAddLinkOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full max-h-[92vh] overflow-y-auto border border-neutral-200 shadow-2xl relative"
            >
              <button 
                onClick={() => setIsAddLinkOpen(false)}
                className="absolute top-5 right-5 p-2 text-neutral-400 hover:text-black rounded-full"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="font-display font-bold text-lg text-[#171717] mb-1">
                Tambah Tautan Kustom
              </h3>
              <p className="text-xs text-neutral-500 mb-4">
                Pasang tombol link ke Google Maps, toko online, atau artikel.
              </p>

              <form onSubmit={handleSaveCustomLink} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Judul Tombol</label>
                  <input 
                    type="text"
                    required
                    value={newLinkTitle}
                    onChange={(e) => setNewLinkTitle(e.target.value)}
                    placeholder="e.g. 📍 Petunjuk Arah Google Maps"
                    className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">URL Tujuan</label>
                  <input 
                    type="text"
                    required
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full text-xs font-mono p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div className="flex items-center gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setIsAddLinkOpen(false)}
                    className="flex-1 py-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs rounded-xl"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 bg-[#285844] hover:bg-[#1E4334] text-white font-semibold text-xs rounded-xl shadow-sm"
                  >
                    Pasang Link
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MODAL: TAMBAH CAPSTER (TIM) ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {isAddTeamOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full max-h-[92vh] overflow-y-auto border border-neutral-200 shadow-2xl relative"
            >
              <button 
                onClick={() => setIsAddTeamOpen(false)}
                className="absolute top-5 right-5 p-2 text-neutral-400 hover:text-black rounded-full"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="font-display font-bold text-lg text-[#171717] mb-1">
                Tambah Capster Baru
              </h3>
              <p className="text-xs text-neutral-500 mb-5">
                Daftarkan tukang cukur yang bertugas di barbershop ini.
              </p>

              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newTeamName.trim()) return;
                  addBarberTeamMember(barber.id, {
                    name: newTeamName.trim(),
                    specialty: newTeamSpecialty.trim() || 'Capster Professional',
                    schedule: newTeamSchedule.trim() || 'Setiap Hari',
                    photo: newTeamPhoto.trim() || '',
                    qrisString: newTeamQrisString || '',
                    qrisMerchant: newTeamQrisMerchant || '',
                    status: 'AVAILABLE'
                  });
                  setIsAddTeamOpen(false);
                  showToast(`Capster ${newTeamName.trim()} berhasil ditambahkan!`);
                }} 
                className="space-y-4"
              >
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Nama Capster</label>
                  <input 
                    type="text"
                    required
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    placeholder="e.g. Mas Doni / Bang Ical"
                    className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Keahlian / Spesialisasi</label>
                  <input 
                    type="text"
                    value={newTeamSpecialty}
                    onChange={(e) => setNewTeamSpecialty(e.target.value)}
                    placeholder="e.g. Fade Master, Two Block, Shaving & Beard"
                    className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Jadwal Shift / Hari Kerja</label>
                  <input 
                    type="text"
                    value={newTeamSchedule}
                    onChange={(e) => setNewTeamSchedule(e.target.value)}
                    placeholder="e.g. Senin - Sabtu (10:00 - 20:00)"
                    className="w-full text-sm font-medium p-3 bg-neutral-50 border border-neutral-300 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Foto Capster (Unggah & Kompres Otomatis)
                  </label>
                  
                  {/* Hidden file input for team photo */}
                  <input
                    type="file"
                    ref={teamPhotoInputRef}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleTeamPhotoSelect(file);
                    }}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                  />

                  <div className="flex items-center gap-3 p-3 bg-neutral-50 border border-neutral-200 rounded-xl">
                    <div 
                      onClick={() => teamPhotoInputRef.current?.click()}
                      className="w-12 h-12 rounded-full overflow-hidden bg-neutral-200 border border-neutral-300 shrink-0 flex items-center justify-center cursor-pointer relative group"
                    >
                      {newTeamPhoto ? (
                        <img src={newTeamPhoto} alt="Capster" className="w-full h-full object-cover" />
                      ) : (
                        <Camera className="w-5 h-5 text-neutral-400 group-hover:text-black" />
                      )}
                      {isCompressingTeamPhoto && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                          <RefreshCw className="w-4 h-4 text-emerald-400 animate-spin" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => teamPhotoInputRef.current?.click()}
                        className="px-3 py-1.5 bg-white border border-neutral-300 hover:border-[#285844] text-xs font-semibold rounded-lg text-neutral-700 hover:text-black cursor-pointer shadow-xs"
                      >
                        {newTeamPhoto ? 'Ganti Foto' : 'Pilih Foto dari HP'}
                      </button>
                      {teamPhotoStats ? (
                        <p className="text-[10px] text-emerald-700 font-medium mt-1">
                          ✓ Terkompresi: {teamPhotoStats.originalFormatted} → {teamPhotoStats.compressedFormatted} (-{teamPhotoStats.savedPercent}%)
                        </p>
                      ) : (
                        <p className="text-[10px] text-neutral-400 mt-1">Format JPG/PNG/WebP. Otomatis diringankan.</p>
                      )}
                    </div>
                  </div>

                  <input 
                    type="url"
                    value={newTeamPhoto}
                    onChange={(e) => {
                      setNewTeamPhoto(e.target.value);
                      setTeamPhotoStats(null);
                    }}
                    placeholder="Atau tempel link URL foto..."
                    className="w-full text-xs font-mono p-2.5 mt-2 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:border-[#285844]"
                  />
                </div>

                {/* Upload Foto QRIS Pribadi Capster (Opsional untuk Tip Langsung) */}
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    QRIS Pribadi Capster (Opsional — untuk Tip Langsung)
                  </label>
                  <input
                    type="file"
                    ref={teamQrisInputRef}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleDecodeNewTeamQris(file);
                      e.target.value = '';
                    }}
                  />
                  <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      {newTeamQrisString ? (
                        <div className="text-xs text-emerald-800 font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="truncate">QRIS Terbaca{newTeamQrisMerchant ? `: ${newTeamQrisMerchant}` : ''}</span>
                        </div>
                      ) : (
                        <p className="text-[11px] text-neutral-500">
                          Upload foto QRIS e-wallet/bank capster agar tip masuk langsung ke dompetnya.
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isDecodingTeamQris}
                      onClick={() => teamQrisInputRef.current?.click()}
                      className="px-3 py-1.5 bg-white border border-neutral-300 hover:border-[#285844] text-xs font-semibold rounded-lg text-neutral-700 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {isDecodingTeamQris ? 'Membaca...' : newTeamQrisString ? 'Ganti QRIS' : 'Upload QRIS'}
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddTeamOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-xl"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Simpan Capster
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MODAL: TARIK SALDO TIP (MIN. RP 15.000) ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        </AnimatePresence>{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MOBILE BOTTOM DRAWER FOR PHONE PREVIEW ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {showMobilePreview && (
          <div className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-black/60 backdrop-blur-xs">
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="bg-[#F7F6F2] rounded-t-3xl h-[90vh] flex flex-col p-4 border-t border-neutral-300 shadow-2xl relative"
            >
              <div className="w-12 h-1.5 bg-neutral-300 rounded-full mx-auto mb-2 shrink-0" />
              <div className="flex justify-between items-center mb-3 px-2 shrink-0">
                <span className="font-display font-bold text-sm text-[#171717]">Live Preview Asli di Layar HP</span>
                <button 
                  onClick={() => setShowMobilePreview(false)}
                  className="p-1.5 bg-neutral-200 rounded-full text-neutral-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Real BarberBioLink inside Drawer */}
              <div className="flex-1 overflow-y-auto rounded-2xl bg-white border border-neutral-200 shadow-sm relative">
                <BarberBioLink customBarber={previewBarber || barber} isPreview={true} />
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>{/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MODAL: KELOLA & UPGRADE PAKET BERLANGGANAN ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {isUpgradeModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div 
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-3xl p-6 sm:p-7 max-w-2xl w-full border border-neutral-200 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            >
              <button 
                onClick={() => {
                  setIsUpgradeModalOpen(false);
                  setUpgradeQrisData(null);
                  setUpgradeTargetPlan(null);
                  setUpgradeSuccess(false);
                }}
                className="absolute top-5 right-5 p-1.5 text-neutral-400 hover:text-black rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {upgradeSuccess ? (
                /* SCREEN 1: UPGRADE BERHASIL */
                <div className="py-10 text-center max-w-md mx-auto">
                  <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <h3 className="font-display font-extrabold text-2xl text-[#171717]">
                    Pembayaran QRIS Berhasil!
                  </h3>
                  <p className="text-sm text-neutral-600 mt-2">
                    Paket langganan <strong>{upgradeTargetPlan === 'barber' ? 'Barber Studio' : 'Capster Pro'}</strong> telah aktif! Semua batasan kuota layanan dan portofolio telah dibuka.
                  </p>
                  <div className="mt-6">
                    <span className="inline-block px-4 py-2 bg-emerald-50 text-emerald-700 text-xs font-semibold rounded-xl border border-emerald-200">
                      ✓ Status Akun Diperbarui Secara Otomatis
                    </span>
                  </div>
                </div>
              ) : upgradeQrisData ? (
                /* SCREEN 2: CHECKOUT QRIS UPGRADE PAKET */
                <div className="max-w-md mx-auto">
                  <div className="flex items-center gap-2 mb-4">
                    <button
                      type="button"
                      onClick={() => {
                        setUpgradeQrisData(null);
                        setUpgradeTargetPlan(null);
                      }}
                      className="p-1.5 rounded-lg hover:bg-neutral-100 text-neutral-600 transition-colors cursor-pointer flex items-center gap-1 text-xs font-medium"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Ganti Paket</span>
                    </button>
                  </div>

                  <div className="text-center mb-5">
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-[#285844] font-bold text-[11px] uppercase tracking-wider">
                      Pembayaran QRIS Otomatis
                    </span>
                    <h3 className="font-display font-black text-xl text-[#171717] mt-2">
                      {isBarberPlan || isCapsterPlan ? 'Perpanjangan' : 'Aktivasi'} {upgradeTargetPlan === 'barber' ? 'Barber Studio' : 'Capster Pro'} ({upgradeQrisData.durationMonths || 1} Bulan)
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Masa aktif baru berlaku s/d <strong>{new Date(calculateNewExpiryDate(barber?.planExpiresAt, upgradeQrisData.durationMonths || 1)).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
                    </p>
                  </div>

                  {/* QR Image Box */}
                  <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-200 flex flex-col items-center shadow-inner">
                    <div className="bg-white p-2.5 rounded-2xl shadow-sm border border-neutral-200">
                      <img 
                        src={upgradeQrisData.qrisImageUrl || upgradeQrisData.qrImageUrl || getDynamicQrisImageUrl(upgradeQrisData.totalAmount || 49000)} 
                        alt="QRIS Code Dinamis" 
                        className="w-44 h-44 sm:w-48 sm:h-48 object-contain"
                      />
                    </div>

                    {/* Total Transfer & Copy Amount */}
                    <div className="w-full mt-3 bg-white p-3 rounded-xl border border-neutral-200 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-neutral-400 font-mono block">TOTAL PEMBAYARAN TEPAT</span>
                        <span className="font-display font-black text-lg sm:text-xl text-[#285844]">
                          Rp {(upgradeQrisData.totalAmount || upgradeQrisData.amount || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(String(upgradeQrisData.totalAmount || upgradeQrisData.amount || ''));
                          setCopiedUpgradeAmount(true);
                          setTimeout(() => setCopiedUpgradeAmount(false), 2000);
                        }}
                        className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                      >
                        {copiedUpgradeAmount ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedUpgradeAmount ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>

                    {/* Important 3 Digit Note */}
                    <div className="mt-2 text-center text-[10.5px] text-amber-800 bg-amber-50/90 border border-amber-200 p-2 rounded-xl w-full">
                      ⚠️ <strong>PENTING:</strong> Transfer <strong>persis sampai 3 digit terakhir</strong> (+Rp {upgradeQrisData.uniqueCode || '...'}) agar terverifikasi otomatis.
                    </div>

                    {/* Polling Live Status Indicator */}
                    <div className="flex items-center justify-center gap-2 mt-3 text-xs font-medium text-neutral-600">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                      </span>
                      <span>Menunggu konfirmasi pembayaran...</span>
                    </div>

                    <div className="w-full mt-2">
                      <QrisProofUpload
                        referenceId={upgradeQrisData.referenceId}
                        type={upgradeQrisData.type || 'PLAN'}
                        customerName={barber?.name || 'Owner Barber'}
                        barberName={barber?.name || ''}
                        serviceName={`${isBarberPlan || isCapsterPlan ? 'Perpanjangan' : 'Aktivasi'} ${upgradeTargetPlan === 'barber' ? 'Barber Studio' : 'Capster Pro'} (${upgradeQrisData.durationMonths || 1} Bulan)`}
                        baseAmount={upgradeQrisData.baseAmount || upgradeQrisData.amount || 0}
                        uniqueCode={upgradeQrisData.uniqueCode || null}
                        amount={upgradeQrisData.totalAmount || upgradeQrisData.amount || 0}
                        qrisImageUrl={upgradeQrisData.qrisImageUrl || upgradeQrisData.qrImageUrl || getDynamicQrisImageUrl(upgradeQrisData.totalAmount || 49000)}
                        onCheckStatus={async () => {
                          if (!isSupabaseConfigured || !supabase || !upgradeQrisData?.referenceId) return false;
                          const { data } = await supabase
                            .from('qris_payments')
                            .select('status')
                            .eq('reference_id', upgradeQrisData.referenceId)
                            .maybeSingle();
                          if (data?.status === 'PAID') {
                            setUpgradeSuccess(true);
                            return true;
                          }
                          return false;
                        }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                /* SCREEN 3: PILIH PAKET */
                <>
                  <div className="text-center max-w-md mx-auto mb-4">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#285844] font-bold">
                      Paket & Kuota Akun
                    </span>
                    <h3 className="font-display font-extrabold text-2xl text-[#171717] mt-1">
                      Pilih Paket Sesuai Kebutuhan
                    </h3>
                    <p className="text-xs text-neutral-500 mt-1">
                      Tingkatkan paket untuk menambah kuota layanan, portofolio tanpa batas, dan fitur tim barbershop.
                    </p>
                  </div>

                  {/* DURATION SELECTOR PILLS */}
                  <div className="flex justify-center mb-6">
                    <div className="inline-flex p-1 bg-neutral-100 rounded-2xl border border-neutral-200/80 gap-1">
                      {SUBSCRIPTION_DURATIONS.map((dur) => {
                        const isSelected = selectedDurationMonths === dur.months;
                        return (
                          <button
                            key={dur.months}
                            type="button"
                            onClick={() => setSelectedDurationMonths(dur.months)}
                            className={`relative px-3 sm:px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                              isSelected
                                ? 'bg-white text-[#285844] shadow-xs'
                                : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200/50'
                            }`}
                          >
                            <span>{dur.label}</span>
                            {dur.discountLabel && (
                              <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold ${
                                isSelected ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-700'
                              }`}>
                                {dur.discountLabel}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                    
                    {/* 1. Paket Free */}
                    <div className={`p-4 rounded-2xl border flex flex-col justify-between transition-all ${
                      isFreePlan ? 'border-2 border-neutral-900 bg-neutral-50/60 shadow-xs' : 'border-neutral-200 bg-white'
                    }`}>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-neutral-800">Free</span>
                          {isFreePlan && (
                            <span className="px-2 py-0.5 rounded-full bg-neutral-900 text-white text-[9.5px] font-bold">
                              Aktif
                            </span>
                          )}
                        </div>
                        <div className="font-display font-black text-xl text-[#171717] mb-2">
                          Rp 0 <span className="text-[10px] text-neutral-400 font-mono font-normal">/selamanya</span>
                        </div>
                        <ul className="space-y-2 text-[11px] text-neutral-600 mb-4">
                          <li className="flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Maks. <strong>5 layanan</strong></span>
                          </li>
                          <li className="flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Maks. <strong>10 portofolio</strong></span>
                          </li>
                          <li className="flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Booking & QRIS</span>
                          </li>
                          <li className="flex items-center gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Sawer Tip Kopi</span>
                          </li>
                        </ul>
                      </div>

                      <button
                        type="button"
                        disabled={isFreePlan || isBarberPlan}
                        onClick={() => handleSwitchPlan('free')}
                        className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          isFreePlan 
                            ? 'bg-neutral-200 text-neutral-500 cursor-default' 
                            : isBarberPlan
                              ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed opacity-60'
                              : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800'
                        }`}
                      >
                        {isFreePlan ? 'Paket Aktif' : isBarberPlan ? 'Paket di Bawah Barber' : 'Pilih Free'}
                      </button>
                    </div>

                    {/* 2. Paket Capster */}
                    {(() => {
                      const capsterPricing = getPlanPrice('capster', selectedDurationMonths);
                      return (
                        <div className={`p-4 rounded-2xl border-2 flex flex-col justify-between relative transition-all ${
                          isCapsterPlan ? 'border-[#285844] bg-[#D9E5DC]/25 shadow-xs' : 'border-[#285844]/60 bg-white'
                        }`}>
                          {/* Floating Top Badge: Single clean pill */}
                          <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                            <span className="px-3 py-0.5 rounded-full bg-[#1E4334] text-white text-[10px] font-bold shadow-xs whitespace-nowrap inline-flex items-center gap-1 border border-[#285844]/60">
                              <span>🔥 Populer</span>
                            </span>
                          </div>

                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2 mt-2">
                              <span className="text-xs font-bold text-[#285844] whitespace-nowrap">Capster Pro</span>
                              {capsterPricing.discountLabel && (
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold tracking-tight whitespace-nowrap">
                                  {capsterPricing.discountLabel}
                                </span>
                              )}
                            </div>
                            <div className="mb-2">
                              {capsterPricing.discount > 0 && (
                                <div className="text-[11px] text-neutral-400 line-through">
                                  Rp {Number(capsterPricing.originalAmount || 0).toLocaleString('id-ID')}
                                </div>
                              )}
                              <div className="font-display font-black text-xl text-[#171717]">
                                Rp {Number(capsterPricing.amount || 0).toLocaleString('id-ID')}{' '}
                                <span className="text-[10px] text-neutral-400 font-mono font-normal">
                                  /{selectedDurationMonths === 1 ? 'bln' : `${selectedDurationMonths} bln`}
                                </span>
                              </div>
                            </div>
                            <ul className="space-y-2 text-[11px] text-neutral-700 mb-4">
                              <li className="flex items-center gap-1.5 font-semibold text-emerald-800">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Layanan <strong>Unlimited</strong></span>
                              </li>
                              <li className="flex items-center gap-1.5 font-semibold text-emerald-800">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Foto <strong>Unlimited</strong></span>
                              </li>
                              <li className="flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Mode Home Service</span>
                              </li>
                              <li className="flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Centang Emas Pro</span>
                              </li>
                            </ul>
                          </div>

                          <button
                            type="button"
                            disabled={isCapsterPlan || isBarberPlan}
                            onClick={() => handleSwitchPlan('capster')}
                            className={`w-full px-3 py-2.5 rounded-xl text-[11.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              isCapsterPlan 
                                ? 'bg-emerald-200 text-emerald-900 cursor-default' 
                                : isBarberPlan
                                  ? 'bg-neutral-100 text-neutral-400 cursor-not-allowed opacity-75'
                                  : 'bg-[#285844] hover:bg-[#1E4334] text-white shadow-sm'
                            }`}
                          >
                            {isCapsterPlan ? (
                              'Paket Aktif'
                            ) : isBarberPlan ? (
                              'Paket di Bawah Barber Studio'
                            ) : (
                              <>
                                <QrCode className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Bayar QRIS • Rp {Math.round(capsterPricing.amount / 1000)}K
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })()}

                    {/* 3. Paket Barber */}
                    {(() => {
                      const barberPricing = getPlanPrice('barber', selectedDurationMonths);
                      return (
                        <div className={`p-4 rounded-2xl border flex flex-col justify-between relative transition-all ${
                          isBarberPlan ? 'border-2 border-amber-500 bg-amber-50/40 shadow-xs' : 'border-neutral-200 bg-white'
                        }`}>
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2 mt-2">
                              <span className="text-xs font-bold text-amber-900 flex items-center gap-1 whitespace-nowrap">
                                <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Barber Studio</span>
                              </span>
                              {barberPricing.discountLabel && (
                                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10.5px] font-bold tracking-tight whitespace-nowrap">
                                  {barberPricing.discountLabel}
                                </span>
                              )}
                            </div>
                            <div className="mb-2">
                              {barberPricing.discount > 0 && (
                                <div className="text-[11px] text-neutral-400 line-through">
                                  Rp {Number(barberPricing.originalAmount || 0).toLocaleString('id-ID')}
                                </div>
                              )}
                              <div className="font-display font-black text-xl text-[#171717]">
                                Rp {Number(barberPricing.amount || 0).toLocaleString('id-ID')}{' '}
                                <span className="text-[10px] text-neutral-400 font-mono font-normal">
                                  /{selectedDurationMonths === 1 ? 'bln' : `${selectedDurationMonths} bln`}
                                </span>
                              </div>
                            </div>
                            <ul className="space-y-2 text-[11px] text-neutral-700 mb-4">
                              <li className="flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>Semua fitur Capster</span>
                              </li>
                              <li className="flex items-center gap-1.5 font-semibold text-amber-900">
                                <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span><strong>Tim Multi-Capster</strong></span>
                              </li>
                              <li className="flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Pilih Capster saat booking</span>
                              </li>
                              <li className="flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Ekspor CSV & Official Studio</span>
                              </li>
                            </ul>
                          </div>

                          <button
                            type="button"
                            disabled={isBarberPlan}
                            onClick={() => handleSwitchPlan('barber')}
                            className={`w-full px-3 py-2.5 rounded-xl text-[11.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                              isBarberPlan 
                                ? 'bg-amber-200 text-amber-900 cursor-default' 
                                : 'border-2 border-[#285844] text-[#285844] hover:bg-[#285844] hover:text-white'
                            }`}
                          >
                            {isBarberPlan ? (
                              'Paket Aktif'
                            ) : (
                              <>
                                <QrCode className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Bayar QRIS • Rp {Math.round(barberPricing.amount / 1000)}K
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })()}

                  </div>

                  <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-center text-[11px] text-neutral-500">
                    💡 Pembayaran diverifikasi otomatis melalui QRIS Realtime. Paket langsung aktif seketika setelah pembayaran terdeteksi.
                  </div>
                </>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>{/* MODAL PENARIKAN SALDO DARI STATISTIK */}
      <AnimatePresence>
        {isWithdrawModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div 
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-2xl p-6 sm:p-7 max-w-md w-full border border-neutral-200 shadow-xl relative max-h-[90vh] overflow-y-auto"
            >
              <button 
                onClick={() => setIsWithdrawModalOpen(false)}
                className="absolute top-5 right-5 p-1.5 text-neutral-400 hover:text-black rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="mb-4">
                <h3 className="font-display font-bold text-lg text-[#171717] flex items-center gap-2">
                  <ArrowDownToLine className="w-5 h-5 text-emerald-700" />
                  <span>Tarik Saldo Pendapatan</span>
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Pencairan saldo omset booking & tip ke rekening bank atau e-wallet kamu.
                </p>
              </div>

              {/* Saldo Dompet Info Card (Light Emerald Theme) */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-50/90 via-emerald-50/50 to-teal-50/40 border border-emerald-200/80 mb-4">
                <div className="flex items-center justify-between text-xs text-emerald-900 font-semibold mb-1">
                  <span className="flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Saldo Siap Ditarik</span>
                  </span>
                  <span className="text-[10.5px] text-emerald-800 bg-emerald-100/90 px-2 py-0.5 rounded-md font-bold">Min. Rp 20.000</span>
                </div>
                <div className="flex items-baseline justify-between gap-2 mt-1">
                  <span className="font-display font-black text-2xl tracking-tight text-[#171717]">
                    {formatRupiah(availableBalance)}
                  </span>
                  {availableBalance >= 20000 && (
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(String(availableBalance))}
                      className="text-xs font-bold text-[#285844] hover:text-[#1E4334] underline underline-offset-2 transition-colors cursor-pointer"
                    >
                      Tarik Semua
                    </button>
                  )}
                </div>
              </div>

              {/* Form Penarikan */}
              <form onSubmit={handleSubmitWithdraw} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Nominal Penarikan
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">
                      Rp
                    </span>
                    <input 
                      type="number" 
                      required
                      min="20000"
                      step="1000"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="20000"
                      className="w-full text-sm font-bold pl-9 pr-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg outline-none focus:border-neutral-900 focus:bg-white"
                    />
                  </div>
                  
                  {/* Quick Preset Buttons */}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {[20000, 50000, 100000, 200000].map((amt) => {
                      const isAvailable = availableBalance >= amt;
                      return (
                        <button
                          key={amt}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => setWithdrawAmount(String(amt))}
                          className={`text-xs px-2.5 py-1 rounded-md font-medium border transition-colors cursor-pointer ${
                            Number(withdrawAmount) === amt 
                              ? 'bg-[#285844] text-white border-[#285844] shadow-xs'
                              : isAvailable 
                                ? 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200' 
                                : 'bg-neutral-50 text-neutral-300 border-neutral-100 cursor-not-allowed'
                          }`}
                        >
                          Rp {Number(amt || 0).toLocaleString('id-ID')}
                        </button>
                      );
                    })}
                  </div>

                  {withdrawAmount && Number(withdrawAmount) < minWithdrawalLimit && (
                    <p className="text-[11px] text-rose-600 mt-1.5 font-medium">
                      Batas minimal penarikan adalah {formatRupiah(minWithdrawalLimit)}
                    </p>
                  )}
                  {withdrawAmount && Number(withdrawAmount) > availableBalance && (
                    <p className="text-[11px] text-rose-600 mt-1.5">
                      Nominal melebihi saldo dompet yang tersedia
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Bank / E-Wallet Tujuan
                    </label>
                    <select
                      value={withdrawBank}
                      onChange={(e) => setWithdrawBank(e.target.value)}
                      className="w-full text-xs font-medium p-2 bg-neutral-50 border border-neutral-300 rounded-lg outline-none focus:border-neutral-900 focus:bg-white cursor-pointer"
                    >
                      <optgroup label="Bank">
                        <option value="BCA">BCA</option>
                        <option value="Mandiri">Bank Mandiri</option>
                        <option value="BRI">Bank BRI</option>
                        <option value="BNI">Bank BNI</option>
                        <option value="Bank Jago">Bank Jago</option>
                        <option value="SeaBank">SeaBank</option>
                        <option value="Permata">Bank Permata</option>
                        <option value="CIMB Niaga">CIMB Niaga</option>
                      </optgroup>
                      <optgroup label="E-Wallet">
                        <option value="DANA">DANA</option>
                        <option value="GoPay">GoPay</option>
                        <option value="OVO">OVO</option>
                        <option value="ShopeePay">ShopeePay</option>
                      </optgroup>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">
                      Nomor Rekening / No. HP
                    </label>
                    <input 
                      type="text" 
                      required
                      value={withdrawAccNumber}
                      onChange={(e) => setWithdrawAccNumber(e.target.value)}
                      placeholder="Nomor rekening / HP"
                      className="w-full text-xs font-mono font-medium p-2 bg-neutral-50 border border-neutral-300 rounded-lg outline-none focus:border-neutral-900 focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Atas Nama Pemilik Rekening
                  </label>
                  <input 
                    type="text" 
                    required
                    value={withdrawAccHolder}
                    onChange={(e) => setWithdrawAccHolder(e.target.value)}
                    placeholder="Nama lengkap di rekening"
                    className="w-full text-xs font-medium p-2 bg-neutral-50 border border-neutral-300 rounded-lg outline-none focus:border-neutral-900 focus:bg-white"
                  />
                </div>

                {/* Summary Box */}
                <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 text-xs space-y-1">
                  <div className="flex justify-between text-neutral-600">
                    <span>Nominal:</span>
                    <span className="font-medium text-neutral-900">
                      Rp {Number(withdrawAmount || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-600">
                    <span>Biaya Admin:</span>
                    <span className="font-medium text-emerald-600">Gratis (Rp 0)</span>
                  </div>
                  <div className="pt-1.5 border-t border-neutral-200 flex justify-between font-bold text-neutral-900">
                    <span>Total Diterima:</span>
                    <span>
                      Rp {Number(withdrawAmount || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsWithdrawModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 rounded-lg cursor-pointer transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={
                      !withdrawAmount || 
                      Number(withdrawAmount) < minWithdrawalLimit || 
                      Number(withdrawAmount) > availableBalance ||
                      !withdrawAccNumber.trim() || 
                      !withdrawAccHolder.trim()
                    }
                    className="px-5 py-2.5 bg-[#285844] hover:bg-[#1E4334] disabled:bg-neutral-200 disabled:text-neutral-400 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-xl cursor-pointer transition-colors shadow-sm"
                  >
                    Kirim Penarikan
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ MODAL: MULAI CUKUR CERDAS & LINK TIKET ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {startCuttingModal.isOpen && startCuttingModal.member && (() => {
          const m = startCuttingModal.member;
          const capsterBookings = getCapsterActiveBookings(m.id, m.name);
          const nearestWarning = getNearestBookingWarning(m);
          const isWalkIn = startCuttingModal.selectedTarget === 'WALK_IN';

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-3xl p-6 sm:p-7 max-w-lg w-full border border-neutral-200 shadow-2xl relative max-h-[90vh] overflow-y-auto"
              >
                <button
                  type="button"
                  onClick={() => setStartCuttingModal({ isOpen: false, member: null, selectedTarget: 'WALK_IN' })}
                  className="absolute top-5 right-5 p-2 text-neutral-400 hover:text-black rounded-full"
                >
                  <X className="w-5 h-5" />
                </button>

                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-neutral-200 border border-neutral-300 shrink-0">
                    {m.photo ? (
                      <img src={m.photo} alt={m.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-bold text-sm text-neutral-500">
                        {m.name?.charAt(0) || 'C'}
                      </div>
                    )}
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg text-[#171717] leading-tight">
                      Mulai Cukur — {m.name}
                    </h3>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Pilih pelanggan yang sedang dilayani agar status tracking otomatis sinkron
                    </p>
                  </div>
                </div>

                {/* Pilihan Antrean Online */}
                <div className="space-y-3 mb-4">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-neutral-800 block">
                      Antrean Online Khusus {m.name} ({capsterBookings.length}):
                    </label>
                    <span className="text-[10px] text-neutral-400 font-mono">Hari Ini</span>
                  </div>

                  {capsterBookings.length > 0 ? (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {capsterBookings.map((b) => {
                        const isSelected = startCuttingModal.selectedTarget === b.id;
                        return (
                          <div
                            key={b.id}
                            onClick={() => setStartCuttingModal((prev) => ({ ...prev, selectedTarget: b.id }))}
                            className={`p-3.5 rounded-2xl border text-left cursor-pointer transition-all flex items-center justify-between gap-3 ${
                              isSelected
                                ? 'border-[#285844] bg-[#F0F5F2] ring-1 ring-[#285844] shadow-2xs'
                                : 'border-neutral-200 hover:border-neutral-300 bg-white'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-[#285844]">
                                  #{String(b.id).slice(-6).toUpperCase()}
                                </span>
                                <span className="font-bold text-xs text-neutral-900 truncate">{b.customerName}</span>
                              </div>
                              <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                                {b.serviceName || 'Layanan Cukur'} • {b.date || 'Hari Ini'}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="inline-flex items-center gap-1 font-mono text-xs font-bold bg-neutral-100 px-2 py-0.5 rounded-md text-neutral-800">
                                <Clock className="w-3 h-3 text-[#285844]" />
                                {b.time || '10:00'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl border border-dashed border-neutral-200 bg-neutral-50 text-center text-xs text-neutral-500">
                      Belum ada antrean booking online untuk {m.name} saat ini.
                    </div>
                  )}

                  {/* Opsi Pelanggan Walk-In */}
                  <div className="pt-2 border-t border-neutral-200">
                    <div
                      onClick={() => setStartCuttingModal((prev) => ({ ...prev, selectedTarget: 'WALK_IN' }))}
                      className={`p-3.5 rounded-2xl border text-left cursor-pointer transition-all flex items-center justify-between gap-3 ${
                        isWalkIn
                          ? 'border-[#285844] bg-[#F0F5F2] ring-1 ring-[#285844] shadow-2xs'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          isWalkIn ? 'bg-[#285844] text-white' : 'bg-neutral-100 text-neutral-600'
                        }`}>
                          <User className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-xs text-neutral-900">Pelanggan Langsung (Walk-In)</div>
                          <div className="text-[10.5px] text-neutral-500">Tamu datang langsung tanpa booking online</div>
                        </div>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        isWalkIn ? 'bg-[#285844] text-white' : 'bg-neutral-100 text-neutral-600'
                      }`}>
                        Offline
                      </span>
                    </div>
                  </div>

                  {/* Warning Box jika pilih Walk-In dan ada jadwal mepet */}
                  {isWalkIn && nearestWarning?.booking && (
                    <div className={`p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                      nearestWarning.isUrgent
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}>
                      <AlertCircle className={`w-4 h-4 mt-0.5 shrink-0 ${
                        nearestWarning.isUrgent ? 'text-red-600' : 'text-amber-600'
                      }`} />
                      <div>
                        <strong className="block font-semibold">
                          {nearestWarning.isUrgent ? '⚠️ Peringatan Jadwal Mepet!' : 'ℹ️ Informasi Jadwal Terdekat:'}
                        </strong>
                        <p className="mt-0.5">
                          Ada booking online pukul <strong>{nearestWarning.booking.time}</strong>{' '}
                          {nearestWarning.diffMinutes > 0 ? `(${nearestWarning.diffMinutes} menit lagi)` : '(sekarang)'}{' '}
                          atas nama <strong>{nearestWarning.booking.customerName}</strong> ({nearestWarning.booking.serviceName || 'Cukur'}).
                          Pastikan pengerjaan walk-in tidak membuat pelanggan online menunggu.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Modal Action */}
                <div className="pt-3 border-t border-neutral-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStartCuttingModal({ isOpen: false, member: null, selectedTarget: 'WALK_IN' })}
                    className="px-4 py-2.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmStartCutting}
                    disabled={updatingCapsterId === m.id}
                    className="px-5 py-2.5 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    {updatingCapsterId === m.id ? 'Memproses...' : 'Konfirmasi Mulai Cukur'}
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ─── MODAL KASIR MINI POS (CATAT TRANSAKSI WALK-IN / OFFLINE) ─── */}
      <AnimatePresence>
        {isWalkInModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="bg-white rounded-3xl border border-neutral-200 shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/70">
                <div>
                  <h3 className="font-display font-bold text-base text-[#171717]">
                    {walkInQrisData ? 'Pembayaran QRIS Walk-In' : 'Catat Transaksi Walk-In'}
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    {walkInQrisData
                      ? 'Minta pelanggan scan QRIS di bawah untuk verifikasi otomatis.'
                      : 'Catat pelanggan offline ke laporan & statistik bisnis.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseWalkInModal}
                  className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {walkInQrisData ? (
                <div className="p-4 sm:p-5 max-h-[82vh] overflow-y-auto">
                  <PaymentTimelineCard
                    isPaid={walkInQrisSuccess}
                    type="WALK_IN_QRIS"
                    referenceId={walkInQrisData.referenceId}
                    bookingId={walkInQrisData.bookingId}
                    customerName={walkInForm.customerName || 'Pelanggan Walk-In'}
                    barberName={barber?.name || 'Barbershop'}
                    serviceName={walkInForm.serviceName || 'Layanan Walk-In'}
                    totalAmount={walkInQrisData.totalAmount}
                    uniqueCode={walkInQrisData.uniqueCode}
                    qrisImageUrl={walkInQrisData.qrisImageUrl}
                    expiresAt={walkInQrisData.expiresAt}
                    cancelLabel="Batalkan Tagihan QRIS"
                    onCancel={handleCloseWalkInModal}
                    doneLabel="Selesai & Tutup"
                    onDone={() => {
                      setIsWalkInModalOpen(false);
                      setWalkInQrisData(null);
                      setWalkInQrisSuccess(false);
                    }}
                    onCheckStatus={async () => {
                      if (!isSupabaseConfigured || !supabase || !walkInQrisData?.bookingId) return false;
                      const { data } = await supabase
                        .from('bookings')
                        .select('booking_status, payment_status')
                        .eq('id', walkInQrisData.bookingId)
                        .maybeSingle();
                      if (data && (data.payment_status === 'PAID' || data.booking_status === 'CONFIRMED' || data.booking_status === 'COMPLETED')) {
                        setWalkInQrisSuccess(true);
                        fetchBookingsFromSupabase(true);
                        return true;
                      }
                      return false;
                    }}
                  />
                </div>
              ) : (
                <form onSubmit={handleSubmitWalkIn} className="p-6 space-y-4">
                  {/* Pilih Layanan */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      Layanan Cukur
                    </label>
                    <select
                      value={walkInForm.isCustomService ? '__CUSTOM__' : walkInForm.serviceId}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setWalkInForm(prev => ({
                            ...prev,
                            isCustomService: true,
                            serviceId: '',
                            serviceName: '',
                            price: ''
                          }));
                        } else {
                          const svc = (barber?.services || []).find(s => String(s.id) === String(val));
                          setWalkInForm(prev => ({
                            ...prev,
                            isCustomService: false,
                            serviceId: svc?.id || '',
                            serviceName: svc?.name || '',
                            price: svc ? String(svc.price || '') : prev.price
                          }));
                        }
                      }}
                      className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-medium text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#285844]/20 focus:border-[#285844]"
                    >
                      {(barber?.services || [])
                        .filter(s => s.isActive !== false)
                        .map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} — {formatRupiah(s.price)}
                          </option>
                        ))}
                      <option value="__CUSTOM__">+ Layanan / Nominal Custom</option>
                    </select>
                  </div>

                  {walkInForm.isCustomService && (
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                        Nama Layanan Custom
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Misal: Potong + Vitamin Rambut"
                        value={walkInForm.serviceName}
                        onChange={(e) => setWalkInForm(prev => ({ ...prev, serviceName: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#285844]/20 focus:border-[#285844]"
                      />
                    </div>
                  )}

                  {/* Nominal Harga & Nama Pelanggan */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                        Nominal (Rp)
                      </label>
                      <input
                        type="number"
                        min={1000}
                        step={500}
                        required
                        placeholder="35000"
                        value={walkInForm.price}
                        onChange={(e) => setWalkInForm(prev => ({ ...prev, price: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-mono font-bold text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#285844]/20 focus:border-[#285844]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                        Nama Pelanggan (Opsional)
                      </label>
                      <input
                        type="text"
                        placeholder="Pelanggan Walk-In"
                        value={walkInForm.customerName}
                        onChange={(e) => setWalkInForm(prev => ({ ...prev, customerName: e.target.value }))}
                        className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#285844]/20 focus:border-[#285844]"
                      />
                    </div>
                  </div>

                  {/* Pilih Capster (untuk Barber Studio dengan Tim) */}
                  {isBarberPlan && Array.isArray(barber?.teamMembers) && barber.teamMembers.length > 0 && (
                    <div>
                      <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                        Capster yang Mengerjakan
                      </label>
                      <select
                        value={walkInForm.capsterId}
                        onChange={(e) => {
                          const member = barber.teamMembers.find(m => String(m.id) === String(e.target.value));
                          setWalkInForm(prev => ({
                            ...prev,
                            capsterId: member?.id || '',
                            capsterName: member?.name || ''
                          }));
                        }}
                        className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-medium text-neutral-900 focus:outline-none focus:ring-2 focus:ring-[#285844]/20 focus:border-[#285844]"
                      >
                        <option value="">Umum / Studio</option>
                        {barber.teamMembers.map(m => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Pilih Metode Pembayaran */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      Metode Pembayaran
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setWalkInForm(prev => ({ ...prev, paymentMethod: 'CASH' }))}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          walkInForm.paymentMethod === 'CASH'
                            ? 'border-[#285844] bg-emerald-50/70 ring-2 ring-[#285844]/15'
                            : 'border-neutral-200 bg-white hover:bg-neutral-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#171717]">
                          <Banknote className="w-4 h-4 text-amber-600" />
                          <span>Tunai (Cash)</span>
                        </div>
                        <p className="text-[10.5px] text-neutral-500 mt-1">
                          Catat omset langsung, uang diterima di tempat.
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setWalkInForm(prev => ({ ...prev, paymentMethod: 'QRIS' }))}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          walkInForm.paymentMethod === 'QRIS'
                            ? 'border-[#285844] bg-emerald-50/70 ring-2 ring-[#285844]/15'
                            : 'border-neutral-200 bg-white hover:bg-neutral-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#171717]">
                          <QrCode className="w-4 h-4 text-emerald-700" />
                          <span>QRIS E-Cukur</span>
                        </div>
                        <p className="text-[10.5px] text-neutral-500 mt-1">
                          Tampil QRIS & masuk ke Saldo Siap Tarik.
                        </p>
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleCloseWalkInModal}
                      className="px-4 py-2.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={walkInSubmitting}
                      className="px-5 py-2.5 bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      {walkInSubmitting
                        ? 'Memproses...'
                        : walkInForm.paymentMethod === 'QRIS'
                        ? 'Buat Tagihan QRIS'
                        : 'Simpan Transaksi Tunai'}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
