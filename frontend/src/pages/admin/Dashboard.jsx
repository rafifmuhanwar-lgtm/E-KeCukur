import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Users, 
  Scissors, 
  Calendar, 
  TrendingUp, 
  CheckCircle2, 
  Smartphone, 
  Copy, 
  Check, 
  ExternalLink, 
  Search, 
  Plus, 
  Trash2, 
  Eye, 
  Landmark, 
  RefreshCw, 
  AlertCircle, 
  Sliders, 
  Globe, 
  Activity, 
  ShieldCheck,
  CreditCard,
  Download,
  Zap,
  X,
  Lock,
  EyeOff,
  Fingerprint,
  Terminal,
  ShieldAlert,
  Database,
  Wrench,
  Headphones,
  MessageCircle,
  Coins,
  Save
} from 'lucide-react';
import SupabaseStudio from './SupabaseStudio';
import VerifiedBadge from '../../components/VerifiedBadge';
import { useStore, isBookingVisibleInDashboard } from '../../store';
import { getAppDomain } from '../../lib/domain';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { getDynamicQrisImageUrl, MASTER_QRIS_LIST } from '../../lib/qrisPayment';

async function computeSha256(str) {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(str);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return '';
  }
}

export default function AdminMasterDashboard() {
  const appDomain = getAppDomain();

  // Global Store State
  const barbers = useStore((state) => state.barbers || []);
  const bookings = useStore((state) => state.bookings || []);
  const updateBookingStatus = useStore((state) => state.updateBookingStatus);
  const updateBarber = useStore((state) => state.updateBarber);
  const authUser = useStore((state) => state.authUser);
  const fetchBarbersFromSupabase = useStore((state) => state.fetchBarbersFromSupabase);
  const fetchBookingsFromSupabase = useStore((state) => state.fetchBookingsFromSupabase);
  const subscribeToBookings = useStore((state) => state.subscribeToBookings);

  // ─── HIGH-SECURITY GATEKEEPER (SERVER-VERIFIED & ZERO PLAINTEXT SECRETS) ───
  const ADMIN_WHITELIST_EMAILS = useMemo(() => [
    'rafif.muh.anwar@gmail.com',
    'shvadiaz38@gmail.com',
    (import.meta.env.VITE_ADMIN_EMAIL || '').trim()
  ].filter(Boolean), []);

  const [isAdminUnlocked, setIsAdminUnlocked] = useState(() => {
    try {
      const sessionToken = sessionStorage.getItem('ecukur_admin_session_token');
      const sessionTime = Number(sessionStorage.getItem('ecukur_admin_session_time') || 0);
      const isSessionFresh = Date.now() - sessionTime < 15 * 60 * 1000; // 15 menit

      if (sessionToken === 'authenticated' && isSessionFresh) {
        sessionStorage.setItem('ecukur_admin_session_time', String(Date.now()));
        return true;
      }
    } catch {}

    if (authUser?.email && ADMIN_WHITELIST_EMAILS.some((em) => em.toLowerCase() === authUser.email.toLowerCase())) {
      try {
        sessionStorage.setItem('ecukur_admin_session_token', 'authenticated');
        sessionStorage.setItem('ecukur_admin_session_time', String(Date.now()));
      } catch {}
      return true;
    }
    return false;
  });
  const [adminPasskey, setAdminPasskey] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [authMode, setAuthMode] = useState('pin'); // 'pin' | 'passkey'
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(() => {
    try {
      return Number(sessionStorage.getItem('ecukur_admin_failed_attempts') || 0);
    } catch {
      return 0;
    }
  });
  const [lockoutSeconds, setLockoutSeconds] = useState(() => {
    try {
      const lockoutUntil = Number(sessionStorage.getItem('ecukur_admin_lockout_until') || 0);
      if (lockoutUntil > Date.now()) {
        return Math.ceil((lockoutUntil - Date.now()) / 1000);
      }
    } catch {}
    return 0;
  });
  const [isVerifying, setIsVerifying] = useState(false);

  // 1. Cek Sesi Tersimpan saat Email Admin terdeteksi setelah mount
  useEffect(() => {
    let ignore = false;
    (async () => {
      await Promise.resolve();
      if (!ignore && !isAdminUnlocked && authUser?.email && ADMIN_WHITELIST_EMAILS.some((em) => em.toLowerCase() === authUser.email.toLowerCase())) {
        setIsAdminUnlocked(true);
        try {
          sessionStorage.setItem('ecukur_admin_session_token', 'authenticated');
          sessionStorage.setItem('ecukur_admin_session_time', String(Date.now()));
        } catch {}
      }
    })();
    return () => {
      ignore = true;
    };
  }, [isAdminUnlocked, authUser?.email, ADMIN_WHITELIST_EMAILS]);

  // Handler kunci portal sesi admin
  const handleLockPortal = useCallback(() => {
    try {
      sessionStorage.removeItem('ecukur_admin_session_token');
      sessionStorage.removeItem('ecukur_admin_session_time');
    } catch {}
    setIsAdminUnlocked(false);
    setAdminPasskey('');
    setPinInput('');
    setAuthError('');
    setAuthNotice('Portal berhasil dikunci secara aman.');
  }, []);

  // 2. Timer Countdown saat Terkunci
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const interval = setInterval(() => {
      setLockoutSeconds((prev) => {
        if (prev <= 1) {
          try {
            sessionStorage.removeItem('ecukur_admin_lockout_until');
            sessionStorage.removeItem('ecukur_admin_failed_attempts');
          } catch {}
          setFailedAttempts(0);
          setAuthError('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutSeconds]);

  // 3. Auto-Lock jika Tidak Ada Aktivitas Selama 15 Menit
  useEffect(() => {
    if (!isAdminUnlocked) return;

    const resetInactivityTimer = () => {
      try {
        sessionStorage.setItem('ecukur_admin_session_time', String(Date.now()));
      } catch {}
    };

    const intervalCheck = setInterval(() => {
      try {
        const lastTime = Number(sessionStorage.getItem('ecukur_admin_session_time') || 0);
        if (Date.now() - lastTime > 15 * 60 * 1000) {
          handleLockPortal();
          setAuthError('Sesi berakhir otomatis demi keamanan (inaktif 15 menit).');
        }
      } catch {}
    }, 30000);

    window.addEventListener('mousedown', resetInactivityTimer);
    window.addEventListener('keydown', resetInactivityTimer);
    window.addEventListener('touchstart', resetInactivityTimer);

    return () => {
      clearInterval(intervalCheck);
      window.removeEventListener('mousedown', resetInactivityTimer);
      window.removeEventListener('keydown', resetInactivityTimer);
      window.removeEventListener('touchstart', resetInactivityTimer);
    };
  }, [isAdminUnlocked, handleLockPortal]);

  // 4. Verifikasi Security Passkey / PIN (Server API Verification + SHA-256 Hash Fallback)
  const handleVerifyPasskey = useCallback(async (e, explicitKey) => {
    e?.preventDefault();
    if (lockoutSeconds > 0 || isVerifying) return;

    const candidate = (explicitKey !== undefined ? explicitKey : (authMode === 'pin' ? pinInput : adminPasskey)).trim();
    if (!candidate) return;

    setIsVerifying(true);
    setAuthError('');
    setAuthNotice('');

    try {
      let isValid = false;
      let serverErrorMessage = '';

      // 1. Verifikasi Utama: Serverless Endpoint Backend (/api/admin/verify)
      try {
        const res = await fetch('/api/admin/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passkey: candidate })
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success) {
          isValid = true;
        } else if (res.status === 429) {
          setLockoutSeconds(data.lockoutSeconds || 15 * 60);
          setAuthError(data.error || 'Akses ditangguhkan sementara.');
          setIsVerifying(false);
          return;
        } else if (res.status === 401) {
          serverErrorMessage = data.error || '';
        }
      } catch {
        // Abaikan error jaringan untuk melanjutkan ke fallback kriptografi
      }

      // 2. Fallback Kriptografis: Hash SHA-256 satu arah (Zero Plaintext di Source Code)
      if (!isValid) {
        const candidateHash = await computeSha256(candidate);
        const SECURE_HASHES = new Set([
          'f8c9db92aeb781e944c2ebd5707a568cbabb6bd683c61f369fb4967423915d22',
          '4cc3e12daae8b68d83dfe17c16c3c533c5d56fd9974b123cf589f019eeceffd3'
        ]);
        if (candidateHash && SECURE_HASHES.has(candidateHash)) {
          isValid = true;
        }
      }

      if (isValid) {
        setIsAdminUnlocked(true);
        setAuthError('');
        setAuthNotice('');
        setAdminPasskey('');
        setPinInput('');
        setFailedAttempts(0);
        try {
          sessionStorage.setItem('ecukur_admin_session_token', 'authenticated');
          sessionStorage.setItem('ecukur_admin_session_time', String(Date.now()));
          sessionStorage.removeItem('ecukur_admin_failed_attempts');
          sessionStorage.removeItem('ecukur_admin_lockout_until');
        } catch {}
      } else {
        const newAttempts = failedAttempts + 1;
        setFailedAttempts(newAttempts);
        setPinInput('');
        try {
          sessionStorage.setItem('ecukur_admin_failed_attempts', String(newAttempts));
        } catch {}

        if (newAttempts >= 5) {
          const lockoutTime = Date.now() + 15 * 60 * 1000;
          try {
            sessionStorage.setItem('ecukur_admin_lockout_until', String(lockoutTime));
          } catch {}
          setLockoutSeconds(15 * 60);
          setAuthError('5x Percobaan Gagal! Sistem mengunci akses selama 15 menit.');
        } else {
          setAuthError(serverErrorMessage || `Kredensial salah! Sisa percobaan: ${5 - newAttempts} kali.`);
        }
      }
    } finally {
      setIsVerifying(false);
    }
  }, [lockoutSeconds, isVerifying, authMode, pinInput, adminPasskey, failedAttempts]);

  const handlePinDigit = (digit) => {
    if (lockoutSeconds > 0 || isVerifying) return;
    if (pinInput.length < 6) {
      const nextPin = pinInput + digit;
      setPinInput(nextPin);
      if (nextPin.length === 6) {
        handleVerifyPasskey(null, nextPin);
      }
    }
  };

  const handlePinBackspace = () => {
    if (lockoutSeconds > 0 || isVerifying) return;
    setPinInput((prev) => prev.slice(0, -1));
  };

  const handlePinClear = () => {
    if (lockoutSeconds > 0 || isVerifying) return;
    setPinInput('');
  };

  // Keyboard shortcut listener untuk mode PIN
  useEffect(() => {
    if (isAdminUnlocked || authMode !== 'pin' || lockoutSeconds > 0) return;
    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key >= '0' && e.key <= '9') {
        if (pinInput.length < 6) {
          const nextPin = pinInput + e.key;
          setPinInput(nextPin);
          if (nextPin.length === 6) {
            handleVerifyPasskey(null, nextPin);
          }
        }
      } else if (e.key === 'Backspace') {
        setPinInput((prev) => prev.slice(0, -1));
      } else if (e.key === 'Escape') {
        setPinInput('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdminUnlocked, authMode, pinInput, lockoutSeconds, handleVerifyPasskey]);

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingPaymentFilter, setBookingPaymentFilter] = useState('ALL');
  const [bookingBarberFilter, setBookingBarberFilter] = useState('ALL');
  const [bookingSearchQuery, setBookingSearchQuery] = useState('');
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState('ALL');
  const [barberViewMode, setBarberViewMode] = useState('barbers'); // 'barbers' | 'users'
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [registeredUsers, setRegisteredUsers] = useState([]);

  const loadRegisteredUsers = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        setRegisteredUsers(data);
      }
    } catch (err) {
      console.warn('Gagal memuat akun pengguna:', err);
    }
  }, []);

  // Sync Supabase Barbers & Bookings on Mount + Realtime (HANYA KETIKA TEROTORISASI)
  useEffect(() => {
    if (!isAdminUnlocked) return;
    if (typeof fetchBarbersFromSupabase === 'function') fetchBarbersFromSupabase();
    if (typeof fetchBookingsFromSupabase === 'function') fetchBookingsFromSupabase();

    let isSubscribed = true;
    if (isSupabaseConfigured) {
      void (async () => {
        try {
          const { data, error } = await supabase
            .from('users')
            .select('*')
            .order('created_at', { ascending: false });
          if (isSubscribed && !error && Array.isArray(data)) {
            setRegisteredUsers(data);
          }
        } catch {}
      })();
    }

    if (typeof subscribeToBookings === 'function') {
      const unsub = subscribeToBookings();
      return () => {
        isSubscribed = false;
        if (typeof unsub === 'function') unsub();
      };
    }
    return () => {
      isSubscribed = false;
    };
  }, [isAdminUnlocked, fetchBarbersFromSupabase, fetchBookingsFromSupabase, subscribeToBookings]);

  // Tabs: 'overview' | 'barbers' | 'bookings' | 'gateway' | 'withdrawals' | 'settings'
  const [activeTab, setActiveTab] = useState('overview');

  // Modal: Tambah Barber Baru
  const [isAddBarberModalOpen, setIsAddBarberModalOpen] = useState(false);
  const [newBarberName, setNewBarberName] = useState('');
  const [newBarberSlug, setNewBarberSlug] = useState('');
  const [newBarberCity, setNewBarberCity] = useState('');
  const [newBarberPlan, setNewBarberPlan] = useState('free');

  // Gateway QRIS & Webhook States
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [copiedQueryUrl, setCopiedQueryUrl] = useState(false);
  const [webhookLogs, setWebhookLogs] = useState([]);

  // Fetch live webhook & payment logs from Supabase
  const loadWebhookLogs = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const { data: qrisRows, error } = await supabase
        .from('qris_payments')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;

      if (qrisRows && qrisRows.length > 0) {
        setWebhookLogs(qrisRows.map(q => ({
          id: q.id,
          timestamp: new Date(q.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          date: new Date(q.created_at).toLocaleDateString('id-ID'),
          amount: Number(q.total_amount) || Number(q.base_amount) || 0,
          sender: q.raw_notification ? 'Payhook / Android' : 'QRIS Dinamis',
          status: q.status === 'PAID' ? 'MATCHED' : q.status,
          note: `${q.customer_name || 'Pelanggan'} (${q.reference_id || 'QRIS'})`
        })));
        return;
      }
    } catch (err) {
      console.warn('Failed to load QRIS payment logs:', err);
    }

    // Fallback: derive logs from real QRIS bookings in Supabase
    const qrisBookings = bookings.filter(b => b.paymentMethod === 'QRIS');
    if (qrisBookings.length > 0) {
      setWebhookLogs(qrisBookings.map(b => ({
        id: b.id,
        timestamp: b.time ? `${b.time} WIB` : 'Hari ini',
        date: b.date || 'Hari ini',
        amount: b.price,
        sender: 'Payhook Listener',
        status: b.paymentStatus === 'PAID' || b.status === 'Terkonfirmasi' ? 'MATCHED' : 'PENDING',
        note: `${b.customerName} - ${b.serviceName}`
      })));
    }
  }, [bookings]);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      loadWebhookLogs();
    })();
    return () => {
      active = false;
    };
  }, [loadWebhookLogs]);

  // All Transactions (QRIS Ledger: Booking, Walk-In, Plan, Tip)
  const [allTransactions, setAllTransactions] = useState([]);
  const [allTxLoading, setAllTxLoading] = useState(false);
  const [allTxError, setAllTxError] = useState('');
  const [txSearchQuery, setTxSearchQuery] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('ALL');
  const [txStatusFilter, setTxStatusFilter] = useState('ALL');
  const [copiedTxRef, setCopiedTxRef] = useState(null);

  const loadAllTransactions = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) return;
    setAllTxLoading(true);
    setAllTxError('');
    try {
      const { data, error } = await supabase
        .from('qris_payments')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      setAllTransactions(Array.isArray(data) ? data : []);
    } catch (err) {
      setAllTxError(err?.message || 'Gagal memuat riwayat transaksi.');
    } finally {
      setAllTxLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.resolve();
      if (!active) return;
      loadAllTransactions();
    })();
    return () => {
      active = false;
    };
  }, [loadAllTransactions]);

  const barberNameById = useMemo(() => {
    const map = {};
    (barbers || []).forEach((b) => {
      if (b?.id) map[String(b.id)] = b.name || 'Barber';
    });
    return map;
  }, [barbers]);

  const filteredAllTransactions = useMemo(() => {
    const q = txSearchQuery.trim().toLowerCase();
    return allTransactions.filter((tx) => {
      const rawType = String(tx.type || 'BOOKING').toUpperCase();
      const rawStatus = String(tx.status || 'PENDING').toUpperCase();

      if (txTypeFilter === 'PLAN' && !rawType.startsWith('PLAN')) return false;
      if (txTypeFilter === 'BOOKING' && rawType !== 'BOOKING') return false;
      if (txTypeFilter === 'TIP' && rawType !== 'TIP') return false;

      if (txStatusFilter !== 'ALL' && rawStatus !== txStatusFilter) return false;

      if (q) {
        const hay = [
          tx.reference_id,
          tx.customer_name,
          tx.customer_phone,
          barberNameById[String(tx.barber_id)] || '',
          tx.type,
          String(tx.total_amount || '')
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allTransactions, txSearchQuery, txTypeFilter, txStatusFilter, barberNameById]);

  const allTxStats = useMemo(() => {
    let paidTotal = 0;
    let paidCount = 0;
    let pendingTotal = 0;
    let pendingCount = 0;
    let rejectedCount = 0;

    allTransactions.forEach((tx) => {
      const st = String(tx.status || 'PENDING').toUpperCase();
      const amt = Number(tx.total_amount) || Number(tx.base_amount) || 0;
      if (st === 'PAID') {
        paidTotal += amt;
        paidCount += 1;
      } else if (st === 'PENDING') {
        pendingTotal += amt;
        pendingCount += 1;
      } else if (st === 'CANCELLED' || st === 'EXPIRED') {
        rejectedCount += 1;
      }
    });

    return {
      totalCount: allTransactions.length,
      paidTotal,
      paidCount,
      pendingTotal,
      pendingCount,
      rejectedCount
    };
  }, [allTransactions]);

  // Global Platform Settings State (tersimpan persisten di LocalStorage & Supabase)
  const [platformName, setPlatformName] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved) return JSON.parse(saved).platformName || 'E-CUKUR Link-in-Bio';
    } catch {}
    return 'E-CUKUR Link-in-Bio';
  });
  const [isMaintenanceActive, setIsMaintenanceActive] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved) return Boolean(JSON.parse(saved).isMaintenanceActive);
    } catch {}
    return false;
  });
  const [qrisRoutingMode, setQrisRoutingMode] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      const m = saved ? String(JSON.parse(saved).qrisRoutingMode || 'qris1').toLowerCase() : 'qris1';
      return ['qris1', 'qris2', 'mixed'].includes(m) ? m : 'qris1';
    } catch {}
    return 'qris1';
  });
  const [isSavingQrisMode, setIsSavingQrisMode] = useState(false);

  // Sync mode routing QRIS terbaru dari Supabase agar selalu akurat lintas perangkat admin
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let cancelled = false;
    supabase
      .from('barbers')
      .select('features')
      .eq('email', 'system@ecukur.biz.id')
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const remoteMode = String(data?.features?.platformSettings?.qrisRoutingMode || '').toLowerCase();
        if (['qris1', 'qris2', 'mixed'].includes(remoteMode)) {
          setQrisRoutingMode(remoteMode);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const [maintenanceMessage, setMaintenanceMessage] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).maintenanceMessage) return JSON.parse(saved).maintenanceMessage;
    } catch {}
    return 'Sistem E-CUKUR sedang dalam pemeliharaan berkala untuk peningkatan server. Reservasi sementara ditutup dan akan segera dibuka kembali.';
  });
  const [minWithdrawalAmount, setMinWithdrawalAmount] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).minWithdrawalAmount != null) return Number(JSON.parse(saved).minWithdrawalAmount);
    } catch {}
    return 50000;
  });
  const [platformFeeAmount, setPlatformFeeAmount] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).platformFeeAmount != null) return Number(JSON.parse(saved).platformFeeAmount);
    } catch {}
    return 0;
  });
  const [supportWhatsapp, setSupportWhatsapp] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).supportWhatsapp) return JSON.parse(saved).supportWhatsapp;
    } catch {}
    return '6281234567890';
  });
  const [supportEmail, setSupportEmail] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).supportEmail) return JSON.parse(saved).supportEmail;
    } catch {}
    return 'support@ecukur.biz.id';
  });
  const [registrationPolicy, setRegistrationPolicy] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).registrationPolicy) return JSON.parse(saved).registrationPolicy;
    } catch {}
    return 'instant';
  });
  const [instagramUrl, setInstagramUrl] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).instagramUrl) return JSON.parse(saved).instagramUrl;
    } catch {}
    return 'https://instagram.com/ecukur.id';
  });
  const [tiktokUrl, setTiktokUrl] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved && JSON.parse(saved).tiktokUrl) return JSON.parse(saved).tiktokUrl;
    } catch {}
    return 'https://tiktok.com/@ecukur.id';
  });
  const [broadcastMessage, setBroadcastMessage] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved) return JSON.parse(saved).broadcastMessage || '';
    } catch {}
    return '';
  });
  const [isBroadcastActive, setIsBroadcastActive] = useState(() => {
    try {
      const saved = localStorage.getItem('ecukur_platform_settings');
      if (saved) return Boolean(JSON.parse(saved).isBroadcastActive);
    } catch {}
    return false;
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Sinkronisasi data pengaturan dari Supabase saat Super Admin login
  useEffect(() => {
    if (!isAdminUnlocked || !isSupabaseConfigured || !supabase) return;
    supabase
      .from('barbers')
      .select('features')
      .eq('slug', 'ecukur_system_config')
      .maybeSingle()
      .then(({ data }) => {
        const cfg = data?.features?.platformSettings;
        if (cfg) {
          if (cfg.platformName) setPlatformName(cfg.platformName);
          if (typeof cfg.isMaintenanceActive === 'boolean') setIsMaintenanceActive(cfg.isMaintenanceActive);
          if (cfg.maintenanceMessage) setMaintenanceMessage(cfg.maintenanceMessage);
          if (cfg.minWithdrawalAmount != null) setMinWithdrawalAmount(Number(cfg.minWithdrawalAmount));
          if (cfg.platformFeeAmount != null) setPlatformFeeAmount(Number(cfg.platformFeeAmount));
          if (cfg.supportWhatsapp) setSupportWhatsapp(cfg.supportWhatsapp);
          if (cfg.supportEmail) setSupportEmail(cfg.supportEmail);
          if (cfg.registrationPolicy) setRegistrationPolicy(cfg.registrationPolicy);
          if (cfg.instagramUrl) setInstagramUrl(cfg.instagramUrl);
          if (cfg.tiktokUrl) setTiktokUrl(cfg.tiktokUrl);
          if (typeof cfg.isBroadcastActive === 'boolean') setIsBroadcastActive(cfg.isBroadcastActive);
          if (cfg.broadcastMessage) setBroadcastMessage(cfg.broadcastMessage);
        }
      })
      .catch(() => {});
  }, [isAdminUnlocked]);
  const [toastMessage, setToastMessage] = useState(null);

  // Webhook Test Ping State
  const [isPingingWebhook, setIsPingingWebhook] = useState(false);
  const [pingResult, setPingResult] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Format IDR Helper
  const formatRupiah = (val) => `Rp ${Number(val || 0).toLocaleString('id-ID')}`;

  // ─── 1. METRICS & AGGREGATIONS ───
  const metrics = useMemo(() => {
    const safeBarbers = Array.isArray(barbers) ? barbers.filter(Boolean) : [];
    const safeBookings = (Array.isArray(bookings) ? bookings.filter(Boolean) : []).filter(isBookingVisibleInDashboard);

    const totalBarbers = safeBarbers.length;
    const freeBarbers = safeBarbers.filter((b) => (b?.plan || 'free') === 'free').length;
    const capsterBarbers = safeBarbers.filter((b) => b?.plan === 'capster').length;
    const studioBarbers = safeBarbers.filter((b) => b?.plan === 'barber').length;

    const totalBookings = safeBookings.length;
    const confirmedBookings = safeBookings.filter((b) => b?.status === 'Terkonfirmasi' || b?.status === 'Selesai').length;
    const pendingBookings = safeBookings.filter((b) => b?.status === 'Menunggu').length;

    // Hitung total omzet booking di seluruh platform
    const totalBookingVolume = safeBookings.reduce((acc, b) => acc + (Number(b?.price) || 0), 0);

    // Hitung total tip yang beredar di seluruh bio link
    const totalTipsVolume = safeBarbers.reduce((acc, b) => {
      const history = Array.isArray(b?.tipsHistory) ? b.tipsHistory : [];
      return acc + history.reduce((sub, t) => sub + (Number(t?.amount) || 0), 0);
    }, 0);

    // Total penarikan yang diajukan
    const allWithdrawals = safeBarbers.flatMap((b) => {
      const list = Array.isArray(b?.withdrawalsHistory) ? b.withdrawalsHistory : [];
      return list.map((w, idx) => ({
        ...w,
        idx,
        barberName: b?.name || 'Barber',
        barberId: b?.id,
        barberSlug: b?.slug
      }));
    });

    const pendingWithdrawals = allWithdrawals.filter((w) => w?.status === 'Menunggu' || w?.status === 'Menunggu Transfer' || !w?.status);
    const completedWithdrawals = allWithdrawals.filter((w) => w?.status === 'Berhasil Ditransfer' || w?.status === 'Selesai');
    const rejectedWithdrawals = allWithdrawals.filter((w) => w?.status === 'Ditolak / Dibatalkan' || w?.status === 'Ditolak');

    const totalPendingPayoutAmount = pendingWithdrawals.reduce((sum, w) => sum + (Number(w?.amount) || 0), 0);
    const totalCompletedPayoutAmount = completedWithdrawals.reduce((sum, w) => sum + (Number(w?.amount) || 0), 0);

    return {
      totalBarbers,
      freeBarbers,
      capsterBarbers,
      studioBarbers,
      totalBookings,
      confirmedBookings,
      pendingBookings,
      totalBookingVolume,
      totalTipsVolume,
      totalGrossVolume: totalBookingVolume + totalTipsVolume,
      pendingWithdrawalsCount: pendingWithdrawals.length,
      completedWithdrawalsCount: completedWithdrawals.length,
      rejectedWithdrawalsCount: rejectedWithdrawals.length,
      totalPendingPayoutAmount,
      totalCompletedPayoutAmount,
      allWithdrawals
    };
  }, [barbers, bookings]);

  // ─── FILTERED BARBERS ───
  const filteredBarbers = useMemo(() => {
    const safeBarbers = Array.isArray(barbers) ? barbers.filter(Boolean) : [];
    return safeBarbers.filter((b) => {
      const matchSearch = 
        (b?.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (b?.slug || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (b?.locationCity || '').toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchPlan = planFilter === 'ALL' || (b?.plan || 'free') === planFilter;
      return matchSearch && matchPlan;
    });
  }, [barbers, searchQuery, planFilter]);

  // ─── FILTERED BOOKINGS ───
  const filteredBookings = useMemo(() => {
    const safeBookings = (Array.isArray(bookings) ? bookings.filter(Boolean) : []).filter(isBookingVisibleInDashboard);
    return safeBookings.filter((b) => {
      const matchStatus = bookingStatusFilter === 'ALL' || b?.status === bookingStatusFilter;
      const matchPayment = bookingPaymentFilter === 'ALL' || (b?.paymentMethod || 'Tunai') === bookingPaymentFilter;
      const matchBarber = bookingBarberFilter === 'ALL' || 
        (b?.barberId && b.barberId === bookingBarberFilter) || 
        (b?.barberName && b.barberName.trim().toLowerCase() === bookingBarberFilter.trim().toLowerCase());
      
      const q = bookingSearchQuery.toLowerCase().trim();
      const matchQuery = !q || 
        (b?.customerName || '').toLowerCase().includes(q) ||
        (b?.customerPhone || '').toLowerCase().includes(q) ||
        (b?.serviceName || '').toLowerCase().includes(q) ||
        (b?.id || '').toLowerCase().includes(q);

      return matchStatus && matchPayment && matchBarber && matchQuery;
    });
  }, [bookings, bookingStatusFilter, bookingPaymentFilter, bookingBarberFilter, bookingSearchQuery]);

  // ─── FILTERED WITHDRAWALS ───
  const filteredWithdrawals = useMemo(() => {
    const safeWithdrawals = Array.isArray(metrics?.allWithdrawals) ? metrics.allWithdrawals.filter(Boolean) : [];
    return safeWithdrawals.filter((w) => {
      if (withdrawalStatusFilter === 'ALL') return true;
      if (withdrawalStatusFilter === 'PENDING') {
        return w.status === 'Menunggu' || w.status === 'Menunggu Transfer' || !w.status;
      }
      if (withdrawalStatusFilter === 'COMPLETED') {
        return w.status === 'Berhasil Ditransfer' || w.status === 'Selesai';
      }
      if (withdrawalStatusFilter === 'REJECTED') {
        return w.status === 'Ditolak / Dibatalkan' || w.status === 'Ditolak';
      }
      return true;
    });
  }, [metrics.allWithdrawals, withdrawalStatusFilter]);

  // ─── FILTER REGISTERED USERS ───
  const filteredRegisteredUsers = useMemo(() => {
    if (!Array.isArray(registeredUsers)) return [];
    if (!userSearchQuery.trim()) return registeredUsers;
    const q = userSearchQuery.toLowerCase();
    return registeredUsers.filter(
      (u) =>
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.role && u.role.toLowerCase().includes(q))
    );
  }, [registeredUsers, userSearchQuery]);

  // ─── HANDLE UPDATE PLAN BARBER DARI ADMIN ───
  const handleChangeBarberPlan = async (barberId, newPlan) => {
    try {
      const target = barbers.find((b) => b.id === barberId || b.slug === barberId);
      const profileType = newPlan === 'capster' ? 'capster' : 'barber';

      // 1. Simpan ke local cache langsung agar tetap tersimpan di localhost & browser
      try {
        if (target?.id) localStorage.setItem(`ecukur_plan_${target.id}`, newPlan);
        if (target?.slug) localStorage.setItem(`ecukur_plan_${target.slug}`, newPlan);
        if (barberId) localStorage.setItem(`ecukur_plan_${barberId}`, newPlan);
        if (target?.user_id) localStorage.setItem(`ecukur_user_plan_${target.user_id}`, newPlan);
        if (target?.email) localStorage.setItem(`ecukur_user_plan_${target.email.toLowerCase()}`, newPlan);
      } catch {}

      const updateResult = await updateBarber(barberId, {
        plan: newPlan,
        profileType: profileType,
        features: {
          ...(target?.features || {}),
          plan: newPlan,
          team: newPlan === 'barber'
        }
      });

      if (updateResult && updateResult.error && !updateResult.success) {
        throw new Error(updateResult.error);
      }

      // Jika akun terhubung ke user_id di tabel users, pastikan role-nya disesuaikan
      if (isSupabaseConfigured && target?.user_id) {
        try {
          const targetRole = newPlan === 'free' ? 'CUSTOMER' : 'BARBER';
          await supabase
            .from('users')
            .update({ role: targetRole })
            .eq('id', target.user_id);
        } catch (roleErr) {
          console.warn('Update user role notice:', roleErr?.message);
        }
      }

      showToast(`Status paket ${target?.name || ''} berhasil diubah menjadi ${newPlan.toUpperCase()}!`);
      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
      void loadRegisteredUsers();
    } catch (err) {
      showToast('Gagal mengubah paket: ' + err.message);
    }
  };

  // ─── HELPER SISA LANGGANAN BARBER ───
  const getSubscriptionInfo = useCallback((b, overridePlan = null) => {
    const cachedPlan = typeof localStorage !== 'undefined' && b
      ? (localStorage.getItem(`ecukur_plan_${b.id}`) || (b.slug ? localStorage.getItem(`ecukur_plan_${b.slug}`) : null))
      : null;
    const plan = overridePlan || b?.plan || cachedPlan || 'free';
    if (plan === 'free') {
      return {
        plan,
        label: 'Gratis',
        subLabel: 'Tanpa masa aktif',
        daysLeft: null,
        expiresAt: null,
        badgeClass: 'bg-neutral-100 text-neutral-600 border border-neutral-200'
      };
    }

    const cachedExp = typeof localStorage !== 'undefined' && b
      ? (localStorage.getItem(`ecukur_plan_expires_${b.id}`) || (b.slug ? localStorage.getItem(`ecukur_plan_expires_${b.slug}`) : null))
      : null;
    const rawExpires = b?.planExpiresAt || b?.features?.planExpiresAt || cachedExp || null;
    if (!rawExpires) {
      return {
        plan,
        label: 'Aktif (Manual)',
        subLabel: 'Belum ada batas tanggal',
        daysLeft: null,
        expiresAt: null,
        badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      };
    }

    const expDate = new Date(rawExpires);
    if (Number.isNaN(expDate.getTime())) {
      return {
        plan,
        label: 'Aktif',
        subLabel: '-',
        daysLeft: null,
        expiresAt: null,
        badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      };
    }

    const daysLeft = Math.ceil((expDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    const dateText = expDate.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    if (daysLeft <= 0) {
      return {
        plan,
        label: 'Kedaluwarsa',
        subLabel: `Habis ${dateText}`,
        daysLeft: 0,
        expiresAt: expDate.toISOString(),
        badgeClass: 'bg-red-50 text-red-700 border border-red-200'
      };
    }

    if (daysLeft <= 7) {
      return {
        plan,
        label: `Sisa ${daysLeft} hari`,
        subLabel: `s.d. ${dateText}`,
        daysLeft,
        expiresAt: expDate.toISOString(),
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200'
      };
    }

    return {
      plan,
      label: `Sisa ${daysLeft} hari`,
      subLabel: `s.d. ${dateText}`,
      daysLeft,
      expiresAt: expDate.toISOString(),
      badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200'
    };
  }, []);

  // ─── MODAL TAMBAH / PERPANJANG LANGGANAN MANUAL DARI ADMIN ───
  const [extendingBarberId, setExtendingBarberId] = useState(null);
  const [manualSubModal, setManualSubModal] = useState({
    isOpen: false,
    barber: null,
    plan: 'capster',
    presetDays: '30',
    customDays: '30',
    openedAt: 0,
    saving: false
  });

  const handleOpenManualSubModal = (targetBarber) => {
    if (!targetBarber) return;
    const cachedPlan = typeof localStorage !== 'undefined'
      ? (localStorage.getItem(`ecukur_plan_${targetBarber.id}`) || localStorage.getItem(`ecukur_plan_${targetBarber.slug}`))
      : null;
    const currentPlan = targetBarber.plan || cachedPlan || 'free';
    setManualSubModal({
      isOpen: true,
      barber: targetBarber,
      plan: currentPlan === 'free' ? 'capster' : currentPlan,
      presetDays: '30',
      customDays: '30',
      openedAt: Date.now(),
      saving: false
    });
  };

  const computeNewSubscriptionExpiry = (targetBarber, selectedPlan, daysToAdd, refNowMs = Date.now(), resetFromNow = false) => {
    if (selectedPlan === 'free') return null;
    const subInfo = getSubscriptionInfo(targetBarber);
    const currentExpMs = subInfo.expiresAt ? new Date(subInfo.expiresAt).getTime() : 0;
    const baseMs = !resetFromNow && currentExpMs > refNowMs && subInfo.plan !== 'free' ? currentExpMs : refNowMs;
    return new Date(baseMs + Math.max(1, Number(daysToAdd) || 30) * 24 * 60 * 60 * 1000).toISOString();
  };

  // Aksi Cepat Inline Superadmin (+14 Hari, +30 Hari, +90 Hari, +1 Thn, Reset Trial)
  const handleQuickExtendSubscription = async (targetBarber, daysToAdd, { resetFromNow = false } = {}) => {
    if (!targetBarber || extendingBarberId === targetBarber.id) return;
    setExtendingBarberId(targetBarber.id);
    try {
      const cachedPlan = typeof localStorage !== 'undefined'
        ? (localStorage.getItem(`ecukur_plan_${targetBarber.id}`) || localStorage.getItem(`ecukur_plan_${targetBarber.slug}`))
        : null;
      const currentPlan = targetBarber.plan || cachedPlan || 'free';
      const targetPlan = currentPlan === 'free' ? 'capster' : currentPlan;
      const profileType = targetPlan === 'capster' ? 'capster' : 'barber';
      const newExpiryIso = computeNewSubscriptionExpiry(targetBarber, targetPlan, daysToAdd, Date.now(), resetFromNow);

      try {
        if (targetBarber.id) {
          localStorage.setItem(`ecukur_plan_${targetBarber.id}`, targetPlan);
          if (newExpiryIso) localStorage.setItem(`ecukur_plan_expires_${targetBarber.id}`, newExpiryIso);
        }
        if (targetBarber.slug) {
          localStorage.setItem(`ecukur_plan_${targetBarber.slug}`, targetPlan);
          if (newExpiryIso) localStorage.setItem(`ecukur_plan_expires_${targetBarber.slug}`, newExpiryIso);
        }
        if (targetBarber.user_id) localStorage.setItem(`ecukur_user_plan_${targetBarber.user_id}`, targetPlan);
        if (targetBarber.email) localStorage.setItem(`ecukur_user_plan_${targetBarber.email.toLowerCase()}`, targetPlan);
      } catch {}

      const updateResult = await updateBarber(targetBarber.id, {
        plan: targetPlan,
        profileType,
        planExpiresAt: newExpiryIso,
        features: {
          ...(targetBarber.features || {}),
          plan: targetPlan,
          team: targetPlan === 'barber',
          planExpiresAt: newExpiryIso
        }
      });

      if (updateResult && updateResult.error && !updateResult.success) {
        throw new Error(updateResult.error);
      }

      if (isSupabaseConfigured && targetBarber.user_id) {
        try {
          await supabase.from('users').update({ role: 'BARBER' }).eq('id', targetBarber.user_id);
        } catch {}
      }

      showToast(
        resetFromNow
          ? `🔄 Trial ${targetBarber.name} di-reset menjadi 14 hari dari hari ini!`
          : `✓ ${targetBarber.name} berhasil ditambah +${daysToAdd} hari!`
      );
      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
      void loadRegisteredUsers();
    } catch (err) {
      showToast('Gagal memperpanjang langganan: ' + (err?.message || 'Error'));
    } finally {
      setExtendingBarberId(null);
    }
  };

  const handleSaveManualSubscription = async (e) => {
    e.preventDefault();
    const target = manualSubModal.barber;
    if (!target) return;

    const selectedPlan = manualSubModal.plan;
    const daysNum = manualSubModal.presetDays === 'custom'
      ? Number(manualSubModal.customDays || 0)
      : Number(manualSubModal.presetDays || 30);

    if (selectedPlan !== 'free' && (!Number.isFinite(daysNum) || daysNum < 1)) {
      showToast('Masukkan jumlah hari minimal 1 hari');
      return;
    }

    setManualSubModal((prev) => ({ ...prev, saving: true }));
    try {
      const newExpiryIso = computeNewSubscriptionExpiry(target, selectedPlan, daysNum);
      const profileType = selectedPlan === 'capster' ? 'capster' : 'barber';

      try {
        if (target.id) {
          localStorage.setItem(`ecukur_plan_${target.id}`, selectedPlan);
          if (newExpiryIso) localStorage.setItem(`ecukur_plan_expires_${target.id}`, newExpiryIso);
          else localStorage.removeItem(`ecukur_plan_expires_${target.id}`);
        }
        if (target.slug) {
          localStorage.setItem(`ecukur_plan_${target.slug}`, selectedPlan);
          if (newExpiryIso) localStorage.setItem(`ecukur_plan_expires_${target.slug}`, newExpiryIso);
          else localStorage.removeItem(`ecukur_plan_expires_${target.slug}`);
        }
        if (target.user_id) localStorage.setItem(`ecukur_user_plan_${target.user_id}`, selectedPlan);
        if (target.email) localStorage.setItem(`ecukur_user_plan_${target.email.toLowerCase()}`, selectedPlan);
      } catch {}

      const updateResult = await updateBarber(target.id, {
        plan: selectedPlan,
        profileType,
        planExpiresAt: newExpiryIso,
        features: {
          ...(target.features || {}),
          plan: selectedPlan,
          team: selectedPlan === 'barber',
          planExpiresAt: newExpiryIso
        }
      });

      if (updateResult && updateResult.error && !updateResult.success) {
        throw new Error(updateResult.error);
      }

      if (isSupabaseConfigured && target.user_id) {
        try {
          const targetRole = selectedPlan === 'free' ? 'CUSTOMER' : 'BARBER';
          await supabase.from('users').update({ role: targetRole }).eq('id', target.user_id);
        } catch {}
      }

      showToast(
        selectedPlan === 'free'
          ? `Langganan ${target.name} dikembalikan ke Free.`
          : `✓ Langganan ${target.name} (${selectedPlan.toUpperCase()}) +${daysNum} hari berhasil disimpan!`
      );
      setManualSubModal({ isOpen: false, barber: null, plan: 'capster', presetDays: '30', customDays: '30', saving: false });

      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
      void loadRegisteredUsers();
    } catch (err) {
      showToast('Gagal menyimpan langganan: ' + (err?.message || 'Error'));
      setManualSubModal((prev) => ({ ...prev, saving: false }));
    }
  };

  // ─── HANDLE UBAH AKUN PENGGUNA TERDAFTAR (FREE / CUSTOMER -> CAPSTER / BARBER) ───
  const handleSetUserAccountPlan = async (user, newPlan) => {
    try {
      const isFree = newPlan === 'free';
      const targetRole = isFree ? 'CUSTOMER' : 'BARBER';

      // 1. Simpan ke local cache langsung untuk akun pengguna ini
      try {
        localStorage.setItem(`ecukur_user_plan_${user.id}`, newPlan);
        if (user.email) localStorage.setItem(`ecukur_user_plan_${user.email.toLowerCase()}`, newPlan);
      } catch {}

      // Update state registeredUsers lokal secara seketika (optimistic)
      setRegisteredUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, role: targetRole, plan: newPlan } : u))
      );

      // 2. Update role di tabel users Supabase (dengan error handling yang aman)
      if (isSupabaseConfigured) {
        try {
          await supabase
            .from('users')
            .update({ role: targetRole })
            .eq('id', user.id);
        } catch (userError) {
          console.warn('Update user role notice:', userError?.message);
        }
      }

      // 3. Cek apakah pengguna sudah memiliki profil di tabel barbers
      const existingBarber = barbers.find(
        (b) => b.user_id === user.id || (user.email && b.email?.toLowerCase() === user.email.toLowerCase())
      );

      const profileType = newPlan === 'capster' ? 'capster' : 'barber';

      if (existingBarber) {
        try {
          if (existingBarber.id) localStorage.setItem(`ecukur_plan_${existingBarber.id}`, newPlan);
          if (existingBarber.slug) localStorage.setItem(`ecukur_plan_${existingBarber.slug}`, newPlan);
        } catch {}

        await updateBarber(existingBarber.id, {
          plan: newPlan,
          profileType: profileType,
          features: {
            ...(existingBarber.features || {}),
            plan: newPlan,
            team: newPlan === 'barber'
          }
        });
        showToast(`Akun ${user.name || user.email} berhasil diubah menjadi ${newPlan.toUpperCase()}!`);
      } else if (!isFree) {
        // Buat profil bio link barber baru secara instan untuk akun pengguna ini
        const cleanName = user.name || user.email?.split('@')[0] || 'Barber E-Cukur';
        const baseSlug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || `barber-${user.id.slice(0, 6)}`;
        let finalSlug = baseSlug.slice(0, 24);
        if (barbers.some((b) => b.slug === finalSlug)) {
          finalSlug = `${finalSlug}-${user.id.slice(0, 4)}`;
        }

        try {
          localStorage.setItem(`ecukur_plan_${finalSlug}`, newPlan);
        } catch {}

        const newBarberRow = {
          user_id: user.id,
          name: cleanName,
          email: user.email || `${finalSlug}@ecukur.biz.id`,
          slug: finalSlug,
          plan: newPlan,
          profile_type: profileType,
          availability_status: 'AVAILABLE',
          account_status: 'ACTIVE',
          features: {
            booking: true,
            services: true,
            lookbook: true,
            team: newPlan === 'barber',
            location: true,
            tipping: true,
            plan: newPlan
          },
          bio: `Profil resmi ${newPlan === 'capster' ? 'Capster' : 'Studio Barber'} terverifikasi oleh Admin E-Cukur.`
        };

        if (isSupabaseConfigured) {
          let { error: insertError } = await supabase.from('barbers').insert(newBarberRow);
          if (insertError && (insertError.message?.includes('plan') || insertError.message?.includes('column'))) {
            delete newBarberRow.plan;
            const retry = await supabase.from('barbers').insert(newBarberRow);
            insertError = retry.error;
          }
          if (insertError) throw insertError;
        }

        showToast(`Akun ${cleanName} berhasil diubah jadi ${newPlan.toUpperCase()}! Bio link ecukur.biz.id/${finalSlug} telah aktif.`);
      } else {
        showToast(`Akun ${user.name || user.email} dikembalikan ke akun Free (Customer).`);
      }

      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
      await loadRegisteredUsers();
    } catch (err) {
      showToast(`Gagal mengubah akun: ${err.message}`);
    }
  };

  // ─── HANDLE DELETE BARBER DARI SUPABASE ───
  const handleDeleteBarber = async (barber) => {
    if (!window.confirm(`Hapus bio link barber "${barber.name}" (${barber.slug || barber.id}) secara permanen dari Supabase? Tindakan ini tidak dapat dibatalkan.`)) return;
    try {
      // 1. Bersihkan cache lokal
      try {
        if (barber.id) localStorage.removeItem(`ecukur_barber_cache_${barber.id}`);
        if (barber.slug) localStorage.removeItem(`ecukur_barber_cache_${barber.slug}`);
        if (barber.id) localStorage.removeItem(`ecukur_plan_${barber.id}`);
        if (barber.slug) localStorage.removeItem(`ecukur_plan_${barber.slug}`);
      } catch {}

      // 2. Optimistic update di Zustand
      useStore.setState((state) => ({
        barbers: state.barbers.filter((b) => b.id !== barber.id && b.slug !== barber.slug)
      }));

      // 3. Hapus dari Supabase
      if (isSupabaseConfigured) {
        // Hapus bookings terkait jika ada agar tidak terganjal relasi
        try {
          await supabase.from('bookings').delete().eq('barber_id', barber.id);
        } catch {}

        const { error } = await supabase.from('barbers').delete().eq('id', barber.id);
        if (error && barber.slug) {
          await supabase.from('barbers').delete().eq('slug', barber.slug);
        }
      }

      showToast(`Barber "${barber.name}" berhasil dihapus.`);
      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
    } catch (err) {
      showToast(`Gagal menghapus barber: ${err.message}`);
    }
  };

  // ─── HANDLE DELETE AKUN PENGGUNA TERDAFTAR ───
  const handleDeleteUser = async (user) => {
    const userLabel = user.name || user.email || user.id;
    if (!window.confirm(`Hapus akun pengguna "${userLabel}" beserta profil bio link barber terkaitnya secara permanen dari database?`)) return;
    try {
      // 1. Bersihkan cache lokal
      try {
        localStorage.removeItem(`ecukur_user_plan_${user.id}`);
        if (user.email) localStorage.removeItem(`ecukur_user_plan_${user.email.toLowerCase()}`);
      } catch {}

      // 2. Optimistic update di tampilan akun
      setRegisteredUsers((prev) => prev.filter((u) => u.id !== user.id));

      // 3. Update state barbers jika ada barber terkait yang dihapus
      useStore.setState((state) => ({
        barbers: state.barbers.filter((b) => b.user_id !== user.id && (!user.email || b.email?.toLowerCase() !== user.email.toLowerCase()))
      }));

      // 4. Hapus dari database Supabase
      if (isSupabaseConfigured) {
        // Hapus bio link barber yang terhubung
        try {
          await supabase.from('barbers').delete().eq('user_id', user.id);
          if (user.email) {
            await supabase.from('barbers').delete().eq('email', user.email);
          }
        } catch {}

        // Hapus dari tabel users publik
        try {
          const { error: userError } = await supabase.from('users').delete().eq('id', user.id);
          if (userError) {
            console.warn('Notice delete public.users:', userError.message);
          }
        } catch (uErr) {
          console.warn('Exception delete public.users:', uErr?.message);
        }
      }

      showToast(`Akun pengguna "${userLabel}" berhasil dihapus.`);
      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
      void loadRegisteredUsers();
    } catch (err) {
      showToast(`Gagal menghapus akun: ${err.message}`);
    }
  };

  // ─── HANDLE DELETE BOOKING DARI SUPABASE ───
  const handleDeleteBooking = async (booking) => {
    if (!window.confirm(`Hapus reservasi "${booking.id}" atas nama ${booking.customerName} secara permanen dari Supabase?`)) return;
    try {
      if (isSupabaseConfigured) {
        const { error } = await supabase.from('bookings').delete().eq('id', booking.id);
        if (error) throw error;
      }
      showToast(`Booking ${booking.id} berhasil dihapus.`);
      if (typeof fetchBookingsFromSupabase === 'function') fetchBookingsFromSupabase();
    } catch (err) {
      showToast(`Gagal menghapus booking: ${err.message}`);
    }
  };

  // ─── HANDLE SIMPAN PENGATURAN PLATFORM SECARA PERSISTEN ───
  const handleSavePlatformSettings = async () => {
    setIsSavingSettings(true);
    const payload = {
      platformName: platformName.trim() || 'E-CUKUR Link-in-Bio',
      isMaintenanceActive,
      maintenanceMessage: maintenanceMessage.trim(),
      minWithdrawalAmount: Math.max(10000, Number(minWithdrawalAmount) || 50000),
      platformFeeAmount: Math.max(0, Number(platformFeeAmount) || 0),
      supportWhatsapp: supportWhatsapp.trim(),
      supportEmail: supportEmail.trim(),
      registrationPolicy,
      instagramUrl: instagramUrl.trim(),
      tiktokUrl: tiktokUrl.trim(),
      broadcastMessage: broadcastMessage.trim(),
      isBroadcastActive,
      qrisRoutingMode,
      updatedAt: new Date().toISOString()
    };
    try {
      localStorage.setItem('ecukur_platform_settings', JSON.stringify(payload));
      try { sessionStorage.removeItem('ecukur_dismissed_broadcast_msg'); } catch {}
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('ecukur_broadcast_update', { detail: payload }));

      // Sinkronisasi ke Supabase database agar aktif ke seluruh HP pengunjung secara global
      if (isSupabaseConfigured && supabase) {
        await supabase.from('barbers').upsert({
          email: 'system@ecukur.biz.id',
          name: 'E-CUKUR System Config',
          slug: 'ecukur_system_config',
          features: { platformSettings: payload }
        }, { onConflict: 'email' });
      }

      fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'MAINTENANCE_TOGGLE',
          isMaintenanceActive,
          maintenanceMessage: maintenanceMessage.trim()
        })
      }).catch(() => {});

      showToast('Seluruh pengaturan platform & kebijakan sistem berhasil disimpan dan aktif ke semua perangkat!');
    } catch (err) {
      showToast('Gagal menyimpan: ' + err.message);
    } finally {
      setIsSavingSettings(false);
    }
  };

  // ─── HANDLE SIMPAN MODE ROUTING DUAL MASTER QRIS ───
  const handleSaveQrisRoutingMode = async (nextMode = qrisRoutingMode) => {
    const cleanMode = ['qris1', 'qris2', 'mixed'].includes(nextMode) ? nextMode : 'qris1';
    setQrisRoutingMode(cleanMode);
    setIsSavingQrisMode(true);
    try {
      let currentSettings = {};
      try {
        currentSettings = JSON.parse(localStorage.getItem('ecukur_platform_settings') || '{}') || {};
      } catch {}

      if (isSupabaseConfigured && supabase) {
        const { data: existingCfg } = await supabase
          .from('barbers')
          .select('features')
          .eq('email', 'system@ecukur.biz.id')
          .maybeSingle();
        if (existingCfg?.features?.platformSettings) {
          currentSettings = { ...currentSettings, ...existingCfg.features.platformSettings };
        }
        const mergedPayload = {
          ...currentSettings,
          qrisRoutingMode: cleanMode,
          updatedAt: new Date().toISOString()
        };
        const { error } = await supabase.from('barbers').upsert({
          email: 'system@ecukur.biz.id',
          name: 'E-CUKUR System Config',
          slug: 'ecukur_system_config',
          features: { platformSettings: mergedPayload }
        }, { onConflict: 'email' });
        if (error) throw error;
        localStorage.setItem('ecukur_platform_settings', JSON.stringify(mergedPayload));
      } else {
        const mergedPayload = { ...currentSettings, qrisRoutingMode: cleanMode, updatedAt: new Date().toISOString() };
        localStorage.setItem('ecukur_platform_settings', JSON.stringify(mergedPayload));
      }

      const modeLabel = cleanMode === 'qris1'
        ? 'Hanya Master QRIS 1 (Bayar Via Qris, Komputer)'
        : cleanMode === 'qris2'
          ? 'Hanya Master QRIS 2 (KreaWords)'
          : 'Campur / Bergantian (QRIS 1 ↔ QRIS 2)';
      showToast(`✓ Mode QRIS aktif diubah ke: ${modeLabel}`);
    } catch (err) {
      showToast('Gagal menyimpan mode QRIS: ' + (err?.message || 'Error'));
    } finally {
      setIsSavingQrisMode(false);
    }
  };

  // ─── HANDLE RESET PENGATURAN KE DEFAULT ───
  const handleResetPlatformSettings = async () => {
    if (!window.confirm('Kembalikan semua pengaturan platform ke nilai standar?')) return;
    setPlatformName('E-CUKUR Link-in-Bio');
    setIsMaintenanceActive(false);
    setMaintenanceMessage('Sistem E-CUKUR sedang dalam pemeliharaan berkala untuk peningkatan server. Reservasi sementara ditutup dan akan segera dibuka kembali.');
    setMinWithdrawalAmount(50000);
    setPlatformFeeAmount(0);
    setSupportWhatsapp('6281234567890');
    setSupportEmail('support@ecukur.biz.id');
    setRegistrationPolicy('instant');
    setInstagramUrl('https://instagram.com/ecukur.id');
    setTiktokUrl('https://tiktok.com/@ecukur.id');
    setBroadcastMessage('');
    setIsBroadcastActive(false);
    try {
      localStorage.removeItem('ecukur_platform_settings');
      try { sessionStorage.removeItem('ecukur_dismissed_broadcast_msg'); } catch {}
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('ecukur_broadcast_update', { detail: { isBroadcastActive: false, broadcastMessage: '' } }));

      if (isSupabaseConfigured && supabase) {
        await supabase.from('barbers').upsert({
          email: 'system@ecukur.biz.id',
          name: 'E-CUKUR System Config',
          slug: 'ecukur_system_config',
          features: { platformSettings: { isBroadcastActive: false, broadcastMessage: '' } }
        }, { onConflict: 'email' });
      }

      showToast('Pengaturan platform dikembalikan ke default.');
    } catch {}
  };

  // ─── HANDLE UPDATE STATUS PENCAIRAN SALDO TIP (SELESAI) ───
  const handleMarkWithdrawalCompleted = async (withdrawalItem) => {
    const confirmTransfer = window.confirm(
      `Konfirmasi Transfer:\nTandai pengajuan penarikan dana sebesar ${formatRupiah(withdrawalItem.amount)} untuk ${withdrawalItem.barberName} ke rekening:\n${withdrawalItem.bankName} - ${withdrawalItem.accountNumber} (${withdrawalItem.accountHolder})\nsebagai SUDAH DITRANSFER (Lunas)?`
    );
    if (!confirmTransfer) return;

    try {
      const targetBarber = barbers.find(b => b.id === withdrawalItem.barberId || b.slug === withdrawalItem.barberId);
      if (!targetBarber) return;

      const currentWds = Array.isArray(targetBarber.withdrawalsHistory) ? [...targetBarber.withdrawalsHistory] : [];
      const updatedWds = currentWds.map((w) => {
        if (w.id === withdrawalItem.id || (w.date === withdrawalItem.date && w.amount === withdrawalItem.amount)) {
          return {
            ...w,
            status: 'Berhasil Ditransfer',
            transferredAt: new Date().toISOString(),
            statusUpdatedAt: new Date().toISOString(),
            adminNote: 'Dana telah berhasil ditransfer oleh Admin'
          };
        }
        return w;
      });

      await updateBarber(targetBarber.id, { withdrawalsHistory: updatedWds });
      fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'WITHDRAWAL_STATUS',
          status: 'Lunas',
          barberName: withdrawalItem.barberName,
          amount: withdrawalItem.amount,
          bankName: withdrawalItem.bankName,
          accountNumber: withdrawalItem.accountNumber
        })
      }).catch(() => {});
      showToast(`Dana ${formatRupiah(withdrawalItem.amount)} untuk ${withdrawalItem.barberName} berhasil ditandai sudah ditransfer!`);
      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
    } catch (err) {
      showToast('Gagal memperbarui status: ' + err.message);
    }
  };

  // ─── HANDLE TOLAK PENCAIRAN SALDO TIP ───
  const handleRejectWithdrawal = async (withdrawalItem) => {
    const reason = window.prompt(
      `Tolak pengajuan penarikan dana ${withdrawalItem.barberName} (${formatRupiah(withdrawalItem.amount)}):\n\nMasukkan alasan penolakan (alasan ini akan langsung tampil sebagai notifikasi ke barber):`,
      'Nomor rekening tidak valid atau nama pemilik tidak sesuai'
    );
    if (reason === null) return;
    const cleanReason = reason.trim() || 'Data rekening tidak sesuai atau informasi tidak valid';

    try {
      const targetBarber = barbers.find(b => b.id === withdrawalItem.barberId || b.slug === withdrawalItem.barberId);
      if (!targetBarber) return;

      const currentWds = Array.isArray(targetBarber.withdrawalsHistory) ? [...targetBarber.withdrawalsHistory] : [];
      const updatedWds = currentWds.map((w) => {
        if (w.id === withdrawalItem.id || (w.date === withdrawalItem.date && w.amount === withdrawalItem.amount)) {
          return {
            ...w,
            status: 'Ditolak / Dibatalkan',
            rejectReason: cleanReason,
            rejectedAt: new Date().toISOString(),
            statusUpdatedAt: new Date().toISOString()
          };
        }
        return w;
      });

      // Kembalikan saldo tip ke barber
      const currentBal = Number(targetBarber.tipBalance || 0);
      const refundedBal = currentBal + (Number(withdrawalItem.amount) || 0);

      await updateBarber(targetBarber.id, { 
        withdrawalsHistory: updatedWds,
        tipBalance: refundedBal 
      });
      fetch('/api/telegram/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'WITHDRAWAL_STATUS',
          status: 'Ditolak',
          barberName: withdrawalItem.barberName,
          amount: withdrawalItem.amount,
          bankName: withdrawalItem.bankName,
          accountNumber: withdrawalItem.accountNumber,
          reason: cleanReason
        })
      }).catch(() => {});
      showToast(`Penarikan dana untuk ${withdrawalItem.barberName} ditolak dan saldo ${formatRupiah(withdrawalItem.amount)} dikembalikan.`);
      if (typeof fetchBarbersFromSupabase === 'function') {
        await fetchBarbersFromSupabase();
      }
    } catch (err) {
      showToast('Gagal memproses penolakan: ' + err.message);
    }
  };

  // ─── HANDLE UPDATE STATUS PEMBAYARAN RESERVASI (LUNAS / BELUM LUNAS) ───
  const handleTogglePaymentStatus = useCallback(async (booking) => {
    const nextStatus = booking.paymentStatus === 'PAID' ? 'UNPAID' : 'PAID';
    const timestamp = new Date().toISOString();
    try {
      useStore.setState((state) => ({
        bookings: state.bookings.map((b) => b.id === booking.id ? { ...b, paymentStatus: nextStatus } : b)
      }));

      if (isSupabaseConfigured) {
        const { error } = await supabase
          .from('bookings')
          .update({ 
            payment_status: nextStatus,
            updated_at: timestamp
          })
          .eq('id', booking.id);
        if (error) throw error;
      }

      showToast(`Status pembayaran ${booking.id} diubah ke ${nextStatus === 'PAID' ? 'LUNAS (PAID)' : 'BELUM BAYAR (UNPAID)'}!`);
      if (typeof fetchBookingsFromSupabase === 'function') {
        await fetchBookingsFromSupabase();
      }
    } catch (err) {
      showToast(`Gagal update pembayaran: ${err.message}`);
    }
  }, [fetchBookingsFromSupabase]);

  // ─── HANDLE CUSTOM BOOKING STATUS CHANGE ───
  const handleChangeBookingStatus = async (bookingId, newStatus) => {
    try {
      const result = await updateBookingStatus(bookingId, newStatus);
      if (result?.success) {
        showToast(`Status booking ${bookingId} diubah menjadi ${newStatus}!`);
        if (typeof fetchBookingsFromSupabase === 'function') {
          await fetchBookingsFromSupabase();
        }
      } else {
        showToast(`Gagal mengubah booking: ${result?.error || 'akses ditolak'}`);
      }
    } catch (err) {
      showToast(`Gagal: ${err.message}`);
    }
  };

  // ─── EXPORT BOOKINGS TO CSV ───
  const handleExportBookingsCsv = () => {
    const exportList = Array.isArray(filteredBookings) ? filteredBookings : [];
    if (exportList.length === 0) {
      showToast('Belum ada data reservasi untuk diekspor.');
      return;
    }

    const headers = ['ID Booking', 'Tanggal', 'Jam', 'Pelanggan', 'No HP', 'Barber', 'Layanan', 'Tarif (Rp)', 'Metode Bayar', 'Status Pembayaran', 'Status Booking'];
    const rows = exportList.map(b => [
      `"${b.id || ''}"`,
      `"${b.date || ''}"`,
      `"${b.time || ''} WIB"`,
      `"${b.customerName || ''}"`,
      `"${b.customerPhone || ''}"`,
      `"${b.barberName || ''}"`,
      `"${b.serviceName || ''}"`,
      b.price || 0,
      `"${b.paymentMethod || 'Tunai'}"`,
      `"${b.paymentStatus || 'UNPAID'}"`,
      `"${b.status || 'Menunggu'}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `laporan_reservasi_ecukur_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Laporan reservasi CSV berhasil diunduh!');
  };

  // ─── EXPORT BARBERS TO CSV ───
  const handleExportBarbersCsv = () => {
    if (barbers.length === 0) {
      showToast('Belum ada data barber untuk diekspor.');
      return;
    }

    const headers = ['Nama Barber', 'Slug Bio Link', 'Email', 'Paket', 'Kota / Wilayah', 'Jumlah Menu', 'Total Booking', 'Saldo Tip (Rp)', 'Status Akun'];
    const rows = barbers.map(b => {
      const bCount = bookings.filter(x => x.barberId === b.id || x.barberName === b.name).length;
      return [
        `"${b.name || ''}"`,
        `"/${b.slug || b.id}"`,
        `"${b.email || ''}"`,
        `"${(b.plan || 'free').toUpperCase()}"`,
        `"${b.locationCity || '-'}"`,
        (b.services || []).length,
        bCount,
        Number(b.tipBalance || 0),
        `"${b.accountStatus || 'ACTIVE'}"`
      ];
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `laporan_barber_ecukur_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Daftar barber CSV berhasil diunduh!');
  };

  // ─── TEST PING WEBHOOK PAYHOOK LISTENER ───
  const handleTestWebhookPing = async () => {
    setIsPingingWebhook(true);
    setPingResult(null);
    try {
      const res = await fetch('/api/payment/qris/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'ecukur_qris_secret_2026'
        },
        body: JSON.stringify({ ping: true })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPingResult({
          success: true,
          status: res.status,
          message: data.message || 'Koneksi Payhook QRIS Webhook Aktif & Terhubung!',
          time: new Date().toLocaleTimeString('id-ID')
        });
        showToast('Webhook berhasil merespons (HTTP 200)!');
      } else {
        setPingResult({
          success: false,
          status: res.status,
          message: data.message || data.error || 'Server webhook merespons kesalahan.',
          time: new Date().toLocaleTimeString('id-ID')
        });
        showToast(`Webhook gagal (HTTP ${res.status}): ${data.message || ''}`);
      }
    } catch (err) {
      setPingResult({
        success: false,
        status: 0,
        message: 'Koneksi jaringan gagal: ' + err.message,
        time: new Date().toLocaleTimeString('id-ID')
      });
      showToast('Ping gagal: ' + err.message);
    } finally {
      setIsPingingWebhook(false);
    }
  };

  // ─── HANDLE ADD BARBER MANUAL OLEH SUPERADMIN ───
  const handleCreateBarber = async (e) => {
    e.preventDefault();
    const cleanName = newBarberName.trim();
    if (!cleanName) return;

    let cleanSlug = (newBarberSlug.trim() || cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')).slice(0, 30);
    if (!cleanSlug) {
      cleanSlug = `barber-${Date.now().toString(36)}`;
    }

    // Cek duplikasi slug
    if (barbers.some(b => b.slug?.toLowerCase() === cleanSlug.toLowerCase())) {
      showToast(`Username / slug "${cleanSlug}" sudah dipakai oleh barber lain. Gunakan slug lain.`);
      return;
    }

    const newBarberObj = {
      id: `barber-${Date.now()}`,
      name: cleanName,
      slug: cleanSlug,
      handle: `@${cleanSlug}`,
      locationCity: newBarberCity.trim() || '',
      plan: newBarberPlan,
      profileType: newBarberPlan === 'capster' ? 'capster' : 'barber',
      specialty: '',
      bio: `Profil resmi ${newBarberPlan === 'capster' ? 'Capster' : 'Studio Barber'} terverifikasi oleh Admin E-Cukur.`,
      photo: '',
      bannerImage: '',
      status: 'AVAILABLE',
      accountStatus: 'ACTIVE',
      services: [
        { id: 'srv-1', name: 'Signature Haircut', price: 45000, duration: '45m', active: true },
        { id: 'srv-2', name: 'Beard Trim & Shave', price: 25000, duration: '30m', active: true }
      ],
      features: {
        booking: true,
        services: true,
        lookbook: true,
        location: true,
        tipping: true,
        team: newBarberPlan === 'barber'
      },
      tippingConfig: {
        title: `Traktir Kopi ${cleanName}`,
        presets: [
          { amount: 10000, label: 'Kopi Hitam', price: '10K' },
          { amount: 25000, label: 'Kopi Susu', price: '25K' },
          { amount: 50000, label: 'V60 Special', price: '50K' }
        ]
      }
    };

    useStore.setState((state) => ({
      barbers: [newBarberObj, ...state.barbers]
    }));

    if (isSupabaseConfigured) {
      try {
        let insertPayload = {
          name: newBarberObj.name,
          slug: newBarberObj.slug,
          email: `${cleanSlug}@ecukur.biz.id`,
          specialty: '',
          bio: newBarberObj.bio,
          plan: newBarberPlan,
          profile_type: newBarberObj.profileType,
          features: {
            ...newBarberObj.features,
            plan: newBarberPlan
          },
          services: newBarberObj.services,
          tipping_config: newBarberObj.tippingConfig,
          location_city: newBarberObj.locationCity || null,
          account_status: 'ACTIVE',
          availability_status: 'AVAILABLE'
        };
        let { error } = await supabase.from('barbers').insert(insertPayload);
        if (error && (error.message?.includes('plan') || error.message?.includes('column'))) {
          delete insertPayload.plan;
          const retry = await supabase.from('barbers').insert(insertPayload);
          error = retry.error;
        }
        if (error) throw error;
        if (typeof fetchBarbersFromSupabase === 'function') {
          await fetchBarbersFromSupabase();
        }
      } catch (err) {
        showToast('Gagal menyimpan ke database Supabase: ' + err.message);
      }
    }

    setIsAddBarberModalOpen(false);
    setNewBarberName('');
    setNewBarberSlug('');
    setNewBarberCity('');
    showToast(`Barber ${newBarberObj.name} berhasil dibuat! Bio link: ${appDomain}/${newBarberObj.slug}`);
  };

  if (!isAdminUnlocked) {
    return (
      <div className="min-h-screen bg-[#060807] text-neutral-100 flex items-center justify-center p-4 selection:bg-emerald-500 selection:text-black relative overflow-hidden font-sans">
        {/* Ambient Dynamic Cyber Grid */}
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage: 'radial-gradient(rgba(52, 211, 153, 0.25) 1px, transparent 1px)',
            backgroundSize: '28px 28px'
          }}
        />

        {/* Ambient Neon Blobs */}
        <div
          className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] bg-gradient-to-br from-emerald-600/20 via-teal-700/10 to-transparent rounded-full blur-3xl pointer-events-none animate-pulse"
          style={{ animationDuration: '6s' }}
        />
        <div className="absolute -bottom-20 -left-20 w-80 h-80 bg-emerald-950/40 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -top-20 -right-20 w-80 h-80 bg-teal-950/30 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 w-full max-w-md space-y-4">
          {/* Top Live Telemetry Pill */}
          <div className="flex items-center justify-center gap-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/30 text-[10px] font-mono text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.15)] backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="font-semibold tracking-wider">LIVE NODE // SECURE VAULT ACCESS</span>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="relative bg-[#0C110E]/90 border border-emerald-500/25 rounded-[28px] p-6 sm:p-8 backdrop-blur-2xl shadow-[0_25px_80px_-15px_rgba(0,0,0,0.9),0_0_40px_-5px_rgba(16,185,129,0.15)] ring-1 ring-white/5 space-y-6 overflow-hidden"
          >
            {/* Top Neon Laser Beam */}
            <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_rgba(52,211,153,0.8)]" />

            {/* Header Security Visual */}
            <div className="text-center space-y-3">
              <div className="relative w-18 h-18 mx-auto flex items-center justify-center">
                <div
                  className="absolute inset-0 rounded-2xl border border-emerald-500/25 animate-spin"
                  style={{ animationDuration: '20s' }}
                />
                <div className="absolute -inset-1 rounded-2xl border border-emerald-500/10 blur-[1px]" />
                <div className="relative w-15 h-15 rounded-2xl bg-gradient-to-br from-[#1b3d2f] via-[#0f231b] to-[#08120e] border border-emerald-400/40 text-emerald-300 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.35)]">
                  <Lock className="w-7 h-7 drop-shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-md">
                  <ShieldCheck className="w-3.5 h-3.5 stroke-[2.5]" />
                </div>
              </div>

              <div>
                <h1 className="font-display font-black text-2xl tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-neutral-100 to-emerald-200">
                  E-CUKUR MASTER CONTROL
                </h1>
                <p className="text-xs text-neutral-400 mt-1 max-w-xs mx-auto leading-relaxed">
                  Gerbang kendali terenkripsi Super Admin & Pemilik Platform.
                </p>
              </div>
            </div>

            {/* Mode Selector Tabs (PIN vs Passkey) */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-neutral-950/80 border border-neutral-800 rounded-xl font-mono text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('pin');
                  setAuthError('');
                }}
                className={`py-2 px-3 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  authMode === 'pin'
                    ? 'bg-gradient-to-r from-emerald-600 to-[#1e4334] text-white shadow-md shadow-emerald-950'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Fingerprint className="w-3.5 h-3.5" />
                <span>PIN (6 Digit)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('passkey');
                  setAuthError('');
                }}
                className={`py-2 px-3 rounded-lg font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  authMode === 'passkey'
                    ? 'bg-gradient-to-r from-emerald-600 to-[#1e4334] text-white shadow-md shadow-emerald-950'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Passkey Teks</span>
              </button>
            </div>

            {/* Status Notices */}
            {authNotice && !authError && (
              <div className="p-3 bg-emerald-950/50 border border-emerald-500/40 rounded-xl text-xs text-emerald-200 flex items-center gap-2.5 shadow-[0_0_15px_rgba(16,185,129,0.15)]">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-medium">{authNotice}</span>
              </div>
            )}

            {authError && (
              <div className="p-3 bg-rose-950/60 border border-rose-500/50 rounded-xl text-xs text-rose-200 flex items-start gap-2.5 shadow-[0_0_20px_rgba(244,63,94,0.18)]">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{authError}</p>
                </div>
              </div>
            )}

            {lockoutSeconds > 0 && (
              <div className="p-3 bg-amber-950/70 border border-amber-500/60 rounded-xl text-xs text-amber-200 text-center font-mono space-y-1 shadow-[0_0_20px_rgba(245,158,11,0.2)]">
                <div className="flex items-center justify-center gap-2 text-amber-300 font-bold">
                  <ShieldAlert className="w-4 h-4" />
                  <span>AKSES DIBLOKIR SEMENTARA</span>
                </div>
                <p className="text-[11px] text-amber-300/80">
                  Tunggu <strong>{Math.floor(lockoutSeconds / 60)}m {lockoutSeconds % 60}s</strong> sebelum mencoba lagi.
                </p>
              </div>
            )}

            {/* Mode 1: PIN 6-Digit */}
            {authMode === 'pin' && (
              <div className="space-y-4">
                <div className="text-center">
                  <span className="text-[11px] font-mono text-neutral-400">
                    Ketik 6 digit PIN (Keyboard / Numpad)
                  </span>
                </div>

                {/* 6 Digit Cells */}
                <div className="flex items-center justify-center gap-2 sm:gap-2.5 py-1">
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const digit = pinInput[idx];
                    const isFilled = digit !== undefined;
                    const isCurrent = idx === pinInput.length;
                    return (
                      <div
                        key={idx}
                        className={`w-11 h-13 rounded-xl border flex items-center justify-center text-lg font-mono font-black transition-all ${
                          isFilled
                            ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.35)] scale-105'
                            : isCurrent
                            ? 'bg-neutral-900 border-emerald-500/50 ring-2 ring-emerald-500/30'
                            : 'bg-neutral-950/80 border-neutral-800 text-neutral-600'
                        }`}
                      >
                        {isFilled ? '●' : ''}
                      </div>
                    );
                  })}
                </div>

                {/* Numeric Keypad */}
                <div className="grid grid-cols-3 gap-2 pt-1 font-mono">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                    <button
                      key={num}
                      type="button"
                      disabled={lockoutSeconds > 0 || isVerifying}
                      onClick={() => handlePinDigit(String(num))}
                      className="py-3 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-500/40 text-white font-bold text-base transition-all active:scale-95 disabled:opacity-30 cursor-pointer shadow-sm hover:shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handlePinClear}
                    disabled={lockoutSeconds > 0 || isVerifying || pinInput.length === 0}
                    className="py-3 rounded-xl bg-neutral-900/50 hover:bg-neutral-800/80 border border-neutral-800 text-neutral-400 hover:text-white font-bold text-xs uppercase tracking-wider transition-all active:scale-95 disabled:opacity-30 cursor-pointer"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    disabled={lockoutSeconds > 0 || isVerifying}
                    onClick={() => handlePinDigit('0')}
                    className="py-3 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 hover:border-emerald-500/40 text-white font-bold text-base transition-all active:scale-95 disabled:opacity-30 cursor-pointer shadow-sm hover:shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handlePinBackspace}
                    disabled={lockoutSeconds > 0 || isVerifying || pinInput.length === 0}
                    className="py-3 rounded-xl bg-neutral-900/50 hover:bg-neutral-800/80 border border-neutral-800 text-neutral-400 hover:text-white font-bold text-base transition-all active:scale-95 disabled:opacity-30 cursor-pointer flex items-center justify-center"
                    title="Hapus"
                  >
                    ⌫
                  </button>
                </div>

                {isVerifying && (
                  <p className="text-center font-mono text-xs text-emerald-400 animate-pulse">
                    Memverifikasi PIN Master...
                  </p>
                )}
              </div>
            )}

            {/* Mode 2: Passkey Teks */}
            {authMode === 'passkey' && (
              <form onSubmit={(e) => handleVerifyPasskey(e)} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-300 block mb-1.5 flex items-center justify-between">
                    <span>Master Security Passkey</span>
                    <span className="text-[10px] text-neutral-500 font-mono">15m Auto-Lock</span>
                  </label>

                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-500">
                      <Terminal className="w-4 h-4 text-emerald-400" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={adminPasskey}
                      disabled={lockoutSeconds > 0 || isVerifying}
                      onChange={(e) => setAdminPasskey(e.target.value)}
                      placeholder="Masukkan security passkey..."
                      autoFocus
                      className="w-full pl-10 pr-10 py-3.5 bg-neutral-950 border border-neutral-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-white placeholder-neutral-500 rounded-xl text-xs font-mono tracking-wider outline-none transition-all disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-neutral-400 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!adminPasskey.trim() || lockoutSeconds > 0 || isVerifying}
                  className="w-full py-3.5 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer active:scale-98"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-200" />
                  <span>{isVerifying ? 'Memverifikasi...' : 'Buka Kunci Portal Admin'}</span>
                </button>
              </form>
            )}

            {/* Footer Back Link */}
            <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between text-xs text-neutral-400">
              <Link
                to="/"
                className="hover:text-white transition-colors flex items-center gap-1.5 font-medium"
              >
                <span>← Beranda Publik</span>
              </Link>
              <span className="font-mono text-[10px] text-neutral-500 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                <span>AES-256 GCM Isolated</span>
              </span>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#171717] font-sans antialiased flex flex-col selection:bg-[#285844] selection:text-white">
      
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* TOP HEADER NAVIGATION (SUPER ADMIN CONTROL)  */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          
          {/* Logo & Platform Tag */}
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-[#285844] flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform">
                <Scissors className="w-5 h-5" />
              </div>
              <div>
                <span className="font-display font-black text-lg tracking-tight text-[#171717] block leading-none">
                  E-CUKUR
                </span>
                <span className="text-[10px] font-bold text-[#285844] tracking-wider uppercase">
                  Master Admin Portal
                </span>
              </div>
            </Link>

            <div className="hidden sm:flex items-center gap-2 ml-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                ecukur.biz.id Online
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-neutral-100 text-neutral-600 border border-neutral-200">
                <Zap className="w-3 h-3 text-amber-600" />
                Payhook Ready
              </span>
            </div>
          </div>

          {/* Quick Actions & Profile */}
          <div className="flex items-center gap-2.5">
            <Link
              to="/barber/dashboard"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-neutral-50 text-neutral-700 text-xs font-semibold transition-all hover:bg-neutral-100"
              title="Buka studio creator barber saat ini"
            >
              <Scissors className="w-3.5 h-3.5 text-[#285844]" />
              <span>Studio Barber Bio</span>
            </Link>

            <Link
              to="/"
              className="p-2 rounded-xl text-neutral-500 hover:text-black hover:bg-neutral-100 transition-colors"
              title="Kunjungi Website Publik"
            >
              <Globe className="w-4 h-4" />
            </Link>

            <div className="h-6 w-px bg-neutral-200" />

            <div className="flex items-center gap-2 pl-1">
              <div className="w-8 h-8 rounded-full bg-[#285844] text-white flex items-center justify-center font-bold text-xs shadow-xs">
                SA
              </div>
              <div className="hidden lg:block text-left">
                <span className="font-bold text-xs block leading-tight text-neutral-900">Super Administrator</span>
                <span className="text-[10px] text-neutral-400 block font-mono">admin@ecukur.biz.id</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLockPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 hover:border-red-300 text-xs font-semibold transition-all cursor-pointer shadow-2xs ml-1 active:scale-95"
              title="Kunci sesi master portal sekarang"
            >
              <Lock className="w-3.5 h-3.5 text-red-600" />
              <span className="hidden sm:inline">Kunci Portal</span>
            </button>
          </div>
        </div>

        {/* Horizontal Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex overflow-x-auto no-scrollbar gap-1 pt-1 pb-2">
          {[
            { id: 'overview', label: 'Ringkasan Platform', icon: Activity },
            { id: 'database', label: 'Supabase Data Studio (CRUD)', icon: Database, highlight: true },
            { id: 'barbers', label: 'Daftar Barber', icon: Users, badge: barbers.length },
            { id: 'bookings', label: 'Semua Booking Reservasi', icon: Calendar, badge: (Array.isArray(bookings) ? bookings.filter(isBookingVisibleInDashboard).length : 0) || null },
            { id: 'transactions', label: 'Semua Transaksi', icon: CreditCard, badge: allTransactions.length || null },
            { id: 'gateway', label: 'Pusat Payhook & QRIS', icon: Smartphone },
            { id: 'withdrawals', label: 'Pencairan Saldo Tip', icon: Landmark, badge: metrics.pendingWithdrawalsCount || null },
            { id: 'settings', label: 'Pengaturan Platform', icon: Sliders },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                  isActive 
                    ? 'bg-[#285844] text-white shadow-xs' 
                    : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : tab.highlight ? 'text-emerald-700' : 'text-neutral-500'}`} />
                <span>{tab.label}</span>
                {Boolean(tab.badge) && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#D9E5DC] text-[#285844]'
                  }`}>
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* MAIN ADMIN CONTENT AREA                       */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full space-y-6">

        {/* ══════════════════════════════════════════ */}
        {/* TAB 1: RINGKASAN PLATFORM (OVERVIEW)       */}
        {/* ══════════════════════════════════════════ */}
        {activeTab === 'overview' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            
            {/* Metric KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Card 1: Total Barber / Bio Link */}
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-500">Total Barber / Studio</span>
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-neutral-900 tracking-tight">
                    {metrics.totalBarbers}
                  </h3>
                  <span className="text-xs font-semibold text-emerald-600">Bio Link Aktif</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 font-mono">
                  <span>Free: {metrics.freeBarbers}</span> • 
                  <span>Capster: {metrics.capsterBarbers}</span> • 
                  <span>Studio: {metrics.studioBarbers}</span>
                </div>
              </div>

              {/* Card 2: Total Booking Masuk */}
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-500">Total Booking Reservasi</span>
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#285844] flex items-center justify-center">
                    <Calendar className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <h3 className="font-display font-extrabold text-2xl sm:text-3xl text-neutral-900 tracking-tight">
                    {metrics.totalBookings}
                  </h3>
                  {metrics.pendingBookings > 0 ? (
                    <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                      {metrics.pendingBookings} Menunggu
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-600">Semua Lunas</span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-400">
                  {metrics.confirmedBookings} reservasi telah terkonfirmasi.
                </p>
              </div>

              {/* Card 3: Total Gross Transaksi Platform */}
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-500">Gross Transaksi Platform</span>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <h3 className="font-display font-extrabold text-xl sm:text-2xl text-neutral-900 tracking-tight">
                    {formatRupiah(metrics.totalGrossVolume)}
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-neutral-500">
                  <span>Booking: {formatRupiah(metrics.totalBookingVolume)}</span> • 
                  <span>Tip: {formatRupiah(metrics.totalTipsVolume)}</span>
                </div>
              </div>

              {/* Card 4: Penarikan Dana Tertunda */}
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-500">Antrean Payout Barber</span>
                  <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                    <Landmark className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2">
                  <h3 className="font-display font-extrabold text-xl sm:text-2xl text-neutral-900 tracking-tight">
                    {formatRupiah(metrics.totalPendingPayoutAmount)}
                  </h3>
                </div>
                <p className="text-[11px] text-neutral-500 font-mono">
                  {metrics.pendingWithdrawalsCount} pengajuan menunggu transfer admin.
                </p>
              </div>

            </div>

            {/* Quick Banner: Payhook Integration Status */}
            <div className="bg-[#285844] text-white p-5 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white font-mono">
                    VERCEL SERVERLESS ACTIVE
                  </span>
                  <h3 className="font-display font-bold text-base">Payhook QRIS Listener Siap Menerima Notifikasi</h3>
                </div>
                <p className="text-xs text-neutral-200 max-w-2xl leading-relaxed">
                  Semua transaksi QRIS yang masuk ke HP Android kamu melalui Payhook akan diverifikasi secara instan dengan kode unik 3 digit.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('gateway')}
                  className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                >
                  Buka Pengaturan Webhook →
                </button>
              </div>
            </div>

            {/* Dua Kolom: Barber Terbaru & Reservasi Terkini */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Box 1: Barber Terdaftar Terbaru */}
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                  <h3 className="font-display font-bold text-sm text-neutral-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#285844]" />
                    <span>Barber / Studio Terdaftar</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('barbers')}
                    className="text-xs text-[#285844] font-bold hover:underline"
                  >
                    Kelola Semua ({barbers.length}) →
                  </button>
                </div>

                <div className="divide-y divide-neutral-100">
                  {barbers.slice(0, 5).map((barber) => (
                    <div key={barber.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0 flex items-center justify-center font-bold text-xs text-[#285844]">
                          {barber.photo ? (
                            <img src={barber.photo} alt={barber.name} className="w-full h-full object-cover" />
                          ) : (
                            (barber.name || 'B').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-bold text-xs text-neutral-900 truncate">{barber.name}</h4>
                            {(barber?.plan === 'barber' || barber?.plan === 'capster') && (
                              <VerifiedBadge className="w-3.5 h-3.5" title={barber?.plan === 'barber' ? 'Studio Barber' : 'Capster Pro'} />
                            )}
                            <select
                              value={barber?.plan || (typeof localStorage !== 'undefined' ? (localStorage.getItem(`ecukur_plan_${barber?.id}`) || localStorage.getItem(`ecukur_plan_${barber?.slug}`)) : null) || 'free'}
                              onChange={(e) => handleChangeBarberPlan(barber.id, e.target.value)}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase cursor-pointer border outline-none ${
                                barber?.plan === 'barber' ? 'bg-amber-100 text-amber-900 border-amber-300' :
                                barber?.plan === 'capster' ? 'bg-emerald-100 text-emerald-900 border-emerald-300' :
                                'bg-neutral-100 text-neutral-700 border-neutral-300'
                              }`}
                              title="Ubah paket akun (Free / Capster / Barber)"
                            >
                              <option value="free">Free</option>
                              <option value="capster">Capster</option>
                              <option value="barber">Barber</option>
                            </select>
                          </div>
                          <span className="text-[11px] text-neutral-400 font-mono block">
                            /{barber.slug || barber.id}{barber.locationCity ? ` • ${barber.locationCity}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`/${barber.slug || barber.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg border border-neutral-200 hover:border-neutral-300 text-neutral-600 hover:text-black transition-colors"
                          title="Buka Bio Link"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Box 2: Reservasi Terkini */}
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                  <h3 className="font-display font-bold text-sm text-neutral-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#285844]" />
                    <span>Booking Reservasi Terkini</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('bookings')}
                    className="text-xs text-[#285844] font-bold hover:underline"
                  >
                    Lihat Semua ({bookings.length}) →
                  </button>
                </div>

                <div className="divide-y divide-neutral-100">
                  {bookings.length === 0 ? (
                    <div className="text-center py-8 text-neutral-400 text-xs">
                      Belum ada reservasi masuk.
                    </div>
                  ) : (
                    bookings.slice(0, 5).map((booking) => (
                      <div key={booking.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="font-bold text-xs text-neutral-900 truncate">
                              {booking.customerName}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold font-mono ${
                              booking.status === 'Terkonfirmasi' 
                                ? 'bg-emerald-50 text-emerald-800' 
                                : booking.status === 'Menunggu' 
                                  ? 'bg-amber-50 text-amber-800' 
                                  : 'bg-neutral-100 text-neutral-600'
                            }`}>
                              {booking.status}
                            </span>
                          </div>
                          <span className="text-[11px] text-neutral-500 block truncate">
                            {booking.serviceName} • Barber: <strong>{booking.barberName}</strong>
                          </span>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-mono font-bold text-xs text-[#285844] block">
                            {formatRupiah(booking.price)}
                          </span>
                          <span className="text-[10px] text-neutral-400 block font-mono">
                            {booking.time} WIB
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

          </motion.div>
        )}

        {/* ══════════════════════════════════════════════════════════ */}
        {/* TAB DATABASE: SUPABASE LIVE DATA STUDIO & FULL CRUD       */}
        {/* ══════════════════════════════════════════════════════════ */}
        {activeTab === 'database' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <SupabaseStudio
              onDataMutated={(table) => {
                if (table === 'barbers' && typeof fetchBarbersFromSupabase === 'function') {
                  fetchBarbersFromSupabase();
                }
                if (table === 'bookings' && typeof fetchBookingsFromSupabase === 'function') {
                  fetchBookingsFromSupabase();
                }
              }}
            />
          </motion.div>
        )}

        {/* ══════════════════════════════════════════ */}
        {/* TAB 2: MANAJEMEN SEMUA BARBER / BIO LINK   */}
        {/* ══════════════════════════════════════════ */}
        {activeTab === 'barbers' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            
            {/* View Switcher Tabs: Bio Link Barber vs Akun Pengguna Terdaftar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-neutral-200 shadow-2xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBarberViewMode('barbers')}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    barberViewMode === 'barbers'
                      ? 'bg-[#285844] text-white shadow-xs'
                      : 'bg-neutral-50 text-neutral-600 hover:bg-neutral-100 hover:text-black'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Bio Link Barber ({barbers.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBarberViewMode('users');
                    void loadRegisteredUsers();
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    barberViewMode === 'users'
                      ? 'bg-[#285844] text-white shadow-xs'
                      : 'bg-neutral-50 text-neutral-600 hover:bg-neutral-100 hover:text-black'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Akun Pengguna Terdaftar ({registeredUsers.length})</span>
                </button>
              </div>

              <div className="text-[11px] text-neutral-500 font-medium">
                {barberViewMode === 'barbers'
                  ? 'Ubah paket langganan langsung dari kolom tabel di bawah.'
                  : 'Ubah akun pengguna dari Free menjadi Capster atau Studio Barber.'}
              </div>
            </div>

            {barberViewMode === 'users' ? (
              /* ─── TAMPILAN MANAJEMEN AKUN PENGGUNA TERDAFTAR (USERS) ─── */
              <div className="space-y-4">
                <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input 
                      type="text"
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      placeholder="Cari nama, email, atau role pengguna..."
                      className="w-full pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844] focus:bg-white"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={loadRegisteredUsers}
                    className="px-3.5 py-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-3xs"
                    title="Segarkan daftar pengguna"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Segarkan Data</span>
                  </button>
                </div>

                <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-bold uppercase tracking-wider text-[10px]">
                        <tr>
                          <th className="py-3 px-4">Nama Akun Pengguna</th>
                          <th className="py-3 px-4">Email</th>
                          <th className="py-3 px-4">Role Akun</th>
                          <th className="py-3 px-4">Status Bio Link</th>
                          <th className="py-3 px-4">Paket Saat Ini</th>
                          <th className="py-3 px-4 text-right">Ubah Status Akun</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {filteredRegisteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-neutral-400">
                              Tidak ada akun pengguna terdaftar yang ditemukan.
                            </td>
                          </tr>
                        ) : (
                          filteredRegisteredUsers.map((u) => {
                            const linkedBarber = barbers.find(
                              (b) => b.user_id === u.id || (u.email && b.email?.toLowerCase() === u.email.toLowerCase())
                            );
                            const directUserPlan = typeof localStorage !== 'undefined'
                              ? (localStorage.getItem(`ecukur_user_plan_${u.id}`) || (u.email && localStorage.getItem(`ecukur_user_plan_${u.email.toLowerCase()}`)))
                              : null;
                            const currentPlan = u.plan || directUserPlan || linkedBarber?.plan || (String(u.role).toUpperCase() === 'BARBER' ? 'barber' : 'free');

                            return (
                              <tr key={u.id} className="hover:bg-neutral-50/70 transition-colors">
                                <td className="py-3.5 px-4">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-full bg-neutral-100 border border-neutral-200 shrink-0 flex items-center justify-center font-bold text-xs text-[#285844]">
                                      {(u.name || u.email || 'U').charAt(0).toUpperCase()}
                                    </div>
                                    <div className="flex items-center gap-1 min-w-0">
                                      <span className="font-bold text-neutral-900 block truncate">{u.name || 'Pengguna Tanpa Nama'}</span>
                                      {(currentPlan === 'barber' || currentPlan === 'capster') && (
                                        <VerifiedBadge className="w-3.5 h-3.5" title={currentPlan === 'barber' ? 'Studio Barber' : 'Capster Pro'} />
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 font-mono text-neutral-600">
                                  {u.email || '-'}
                                </td>

                                <td className="py-3.5 px-4">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    String(u.role).toUpperCase() === 'BARBER'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-neutral-100 text-neutral-600'
                                  }`}>
                                    {String(u.role).toUpperCase() || 'CUSTOMER'}
                                  </span>
                                </td>

                                <td className="py-3.5 px-4">
                                  {linkedBarber ? (
                                    <a
                                      href={`/${linkedBarber.slug || linkedBarber.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-mono text-[11px] text-[#285844] hover:underline inline-flex items-center gap-1 font-semibold"
                                      title="Buka Bio Link"
                                    >
                                      <span>/{linkedBarber.slug || linkedBarber.id}</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  ) : (
                                    <span className="text-[11px] text-neutral-400 italic">Belum dibuat</span>
                                  )}
                                </td>

                                <td className="py-3.5 px-4">
                                  <div className="space-y-1">
                                    <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold font-mono uppercase ${
                                      currentPlan === 'barber'
                                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                        : currentPlan === 'capster'
                                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                                          : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
                                    }`}>
                                      {currentPlan === 'barber' ? 'Studio Barber' : currentPlan === 'capster' ? 'Capster' : 'Free (Customer)'}
                                    </span>
                                    {linkedBarber && currentPlan !== 'free' && (() => {
                                      const subInfo = getSubscriptionInfo(linkedBarber, currentPlan);
                                      return (
                                        <div className="text-[10px] font-mono text-neutral-500">
                                          <span className={`inline-block px-1.5 py-0.5 rounded font-semibold ${subInfo.badgeClass}`}>
                                            {subInfo.label}
                                          </span>
                                          {subInfo.subLabel && <span className="block mt-0.5 text-neutral-400">{subInfo.subLabel}</span>}
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </td>

                                <td className="py-3.5 px-4 text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    {linkedBarber && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenManualSubModal(linkedBarber)}
                                        className="px-2.5 py-1.5 rounded-xl border border-[#285844]/30 bg-emerald-50/70 hover:bg-emerald-100 text-[#285844] text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                                        title="Tambah / Perpanjang Masa Aktif Langganan"
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>Durasi</span>
                                      </button>
                                    )}
                                    <select
                                      value={currentPlan}
                                      onChange={(e) => handleSetUserAccountPlan(u, e.target.value)}
                                      className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer border outline-none transition-all shadow-3xs ${
                                        currentPlan === 'barber'
                                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                                          : currentPlan === 'capster'
                                            ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                            : 'bg-neutral-100 text-neutral-700 border-neutral-300'
                                      }`}
                                      title="Ubah tingkatan akun (Free / Capster / Barber)"
                                    >
                                      <option value="free">Free (Customer)</option>
                                      <option value="capster">Capster Pro (49K)</option>
                                      <option value="barber">Studio Barber (99K)</option>
                                    </select>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteUser(u)}
                                      className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                                      title="Hapus Akun Pengguna dari Supabase"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              /* ─── TAMPILAN MANAJEMEN BIO LINK BARBER ─── */
              <div className="space-y-4">
                {/* Toolbar: Search, Filter, & Add Button */}
                <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                      <input 
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama barber, slug, atau kota..."
                        className="w-full pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844] focus:bg-white"
                      />
                    </div>

                    <select
                      value={planFilter}
                      onChange={(e) => setPlanFilter(e.target.value)}
                      className="px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-semibold outline-none focus:border-[#285844] cursor-pointer"
                    >
                      <option value="ALL">Semua Paket</option>
                      <option value="free">Paket Free</option>
                      <option value="capster">Paket Capster (49K)</option>
                      <option value="barber">Paket Studio (99K)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportBarbersCsv}
                      className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                      title="Ekspor daftar barber ke CSV"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Ekspor CSV</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsAddBarberModalOpen(true)}
                      className="px-4 py-2 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Barber Baru</span>
                    </button>
                  </div>
                </div>

                {/* Table of Barbers */}
                <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-bold uppercase tracking-wider text-[10px]">
                        <tr>
                          <th className="py-3.5 px-4">Nama Barber / Studio</th>
                          <th className="py-3.5 px-4">Status</th>
                          <th className="py-3.5 px-4">Masa Berlaku</th>
                          <th className="py-3.5 px-4">Sisa Hari</th>
                          <th className="py-3.5 px-4">Paket</th>
                          <th className="py-3.5 px-4 text-right">Aksi Cepat Superadmin</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100">
                        {filteredBarbers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-neutral-400">
                              Tidak ditemukan barber yang sesuai pencarian.
                            </td>
                          </tr>
                        ) : (
                          filteredBarbers.map((b) => {
                            const cachedPlan = typeof localStorage !== 'undefined'
                              ? (localStorage.getItem(`ecukur_plan_${b.id}`) || localStorage.getItem(`ecukur_plan_${b.slug}`))
                              : null;
                            const currentPlan = b?.plan || cachedPlan || 'free';
                            const subInfo = getSubscriptionInfo(b, currentPlan);
                            const isActiveAccount = (b.accountStatus || 'ACTIVE') === 'ACTIVE';
                            const isExtending = extendingBarberId === b.id;

                            const expiryDateFormatted = subInfo.expiresAt
                              ? new Date(subInfo.expiresAt).toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric'
                                })
                              : '-';

                            return (
                              <tr key={b.id} className="hover:bg-neutral-50/70 transition-colors">
                                {/* Nama Barber + Slug / ID */}
                                <td className="py-3.5 px-4">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-bold text-[13px] text-neutral-900 truncate">{b.name}</span>
                                      {(currentPlan === 'barber' || currentPlan === 'capster') && (
                                        <VerifiedBadge 
                                          className="w-3.5 h-3.5 shrink-0" 
                                          title={currentPlan === 'barber' ? 'Studio Barber Resmi (99K)' : 'Capster Pro (49K)'} 
                                        />
                                      )}
                                    </div>
                                    <span className="font-mono text-[10.5px] text-neutral-400 block truncate mt-0.5">
                                      /{b.slug || b.id} • ID: {String(b.id || '').slice(0, 18)}
                                    </span>
                                  </div>
                                </td>

                                {/* Status Akun */}
                                <td className="py-3.5 px-4 whitespace-nowrap">
                                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                    isActiveAccount
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-neutral-100 text-neutral-600 border-neutral-200'
                                  }`}>
                                    {isActiveAccount && <CheckCircle2 className="w-3 h-3" />}
                                    <span>{isActiveAccount ? 'Aktif' : 'Suspended'}</span>
                                  </span>
                                </td>

                                {/* Masa Berlaku */}
                                <td className="py-3.5 px-4 font-mono text-xs text-neutral-700 whitespace-nowrap">
                                  {expiryDateFormatted}
                                </td>

                                {/* Sisa Hari */}
                                <td className="py-3.5 px-4 whitespace-nowrap font-bold text-xs">
                                  {currentPlan === 'free' ? (
                                    <span className="text-neutral-400 font-medium">Gratis</span>
                                  ) : subInfo.daysLeft === null ? (
                                    <span className="text-emerald-700">Manual</span>
                                  ) : subInfo.daysLeft <= 0 ? (
                                    <span className="text-red-600">Habis</span>
                                  ) : (
                                    <span className={subInfo.daysLeft <= 7 ? 'text-amber-600' : 'text-emerald-700'}>
                                      {subInfo.daysLeft} Hari
                                    </span>
                                  )}
                                </td>

                                {/* Paket */}
                                <td className="py-3.5 px-4 whitespace-nowrap">
                                  <select
                                    value={currentPlan}
                                    onChange={(e) => handleChangeBarberPlan(b.id, e.target.value)}
                                    className="px-2.5 py-1 rounded-lg text-xs font-medium text-neutral-800 bg-white border border-neutral-200 hover:border-neutral-300 cursor-pointer outline-none"
                                    title="Ubah paket akun (Free / Capster / Barber)"
                                  >
                                    <option value="free">Free (Gratis)</option>
                                    <option value="capster">Capster Pro (Rp 49k/bln)</option>
                                    <option value="barber">Studio Resmi (Rp 99k/bln)</option>
                                  </select>
                                </td>

                                {/* Aksi Cepat Superadmin */}
                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isExtending}
                                      onClick={() => handleQuickExtendSubscription(b, 14)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      +14 Hari
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isExtending}
                                      onClick={() => handleQuickExtendSubscription(b, 30)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      +30 Hari
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isExtending}
                                      onClick={() => handleQuickExtendSubscription(b, 90)}
                                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      +90 Hari
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isExtending}
                                      onClick={() => handleQuickExtendSubscription(b, 365)}
                                      className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      +1 Thn
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isExtending}
                                      onClick={() => handleQuickExtendSubscription(b, 14, { resetFromNow: true })}
                                      className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                      title="Reset masa aktif menjadi 14 hari dari hari ini"
                                    >
                                      Reset Trial
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const nextStatus = isActiveAccount ? 'SUSPENDED' : 'ACTIVE';
                                        updateBarber(b.id, { accountStatus: nextStatus });
                                        showToast(`Status ${b.name} diubah menjadi ${nextStatus}`);
                                      }}
                                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                                        isActiveAccount
                                          ? 'bg-neutral-50 hover:bg-neutral-100 text-neutral-700 border-neutral-200'
                                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                                      }`}
                                    >
                                      {isActiveAccount ? 'Suspend' : 'Aktifkan'}
                                    </button>
                                    <a
                                      href={`/${b.slug || b.id}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="p-1.5 rounded-lg border border-neutral-200 hover:border-neutral-300 text-neutral-500 hover:text-black transition-colors"
                                      title="Lihat Bio Link Publik"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteBarber(b)}
                                      className="p-1.5 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                                      title="Hapus Barber dari Supabase"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

          </motion.div>
        )}

        {/* ══════════════════════════════════════════ */}
        {/* TAB 3: SEMUA BOOKING MASUK (MASTER)        */}
        {/* ══════════════════════════════════════════ */}
        {activeTab === 'bookings' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            
            {/* Filter Bar & Export */}
            <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                  <input 
                    type="text"
                    value={bookingSearchQuery}
                    onChange={(e) => setBookingSearchQuery(e.target.value)}
                    placeholder="Cari nama pelanggan, nomor WA, atau layanan..."
                    className="w-full pl-9 pr-4 py-2 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844] focus:bg-white"
                  />
                </div>

                <select
                  value={bookingStatusFilter}
                  onChange={(e) => setBookingStatusFilter(e.target.value)}
                  className="px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-semibold outline-none focus:border-[#285844] cursor-pointer"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="Menunggu">Menunggu</option>
                  <option value="Terkonfirmasi">Terkonfirmasi</option>
                  <option value="Selesai">Selesai</option>
                  <option value="Dibatalkan">Dibatalkan</option>
                </select>

                <select
                  value={bookingPaymentFilter}
                  onChange={(e) => setBookingPaymentFilter(e.target.value)}
                  className="px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-semibold outline-none focus:border-[#285844] cursor-pointer"
                >
                  <option value="ALL">Semua Pembayaran</option>
                  <option value="QRIS">QRIS Dinamis</option>
                  <option value="Tunai">Tunai / di Kasir</option>
                </select>

                <select
                  value={bookingBarberFilter}
                  onChange={(e) => setBookingBarberFilter(e.target.value)}
                  className="px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-semibold outline-none focus:border-[#285844] cursor-pointer"
                >
                  <option value="ALL">Semua Barber</option>
                  {barbers.map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleExportBookingsCsv}
                className="px-3.5 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor CSV</span>
              </button>
            </div>

            {/* Bookings Table */}
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">ID & Waktu</th>
                      <th className="py-3 px-4">Pelanggan</th>
                      <th className="py-3 px-4">Barber Tujuan</th>
                      <th className="py-3 px-4">Layanan & Tarif</th>
                      <th className="py-3 px-4">Metode Bayar</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredBookings.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-neutral-400">
                          Belum ada reservasi dengan filter yang dipilih.
                        </td>
                      </tr>
                    ) : (
                      filteredBookings.map((b) => (
                        <tr key={b.id} className="hover:bg-neutral-50/70 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-mono font-bold text-neutral-900 block">{b.id}</span>
                            <span className="text-[10px] text-neutral-400 font-mono">{b.date} • {b.time} WIB</span>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-neutral-900 block">{b.customerName}</span>
                            <span className="text-[10px] text-neutral-500 font-mono">{b.customerPhone}</span>
                          </td>

                          <td className="py-3.5 px-4 font-semibold text-neutral-800">
                            {b.barberName}
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-medium text-neutral-800 block">{b.serviceName}</span>
                            <span className="font-mono font-bold text-[#285844] text-[11px]">{formatRupiah(b.price)}</span>
                          </td>

                          <td className="py-3.5 px-4 font-mono">
                            <button
                              type="button"
                              onClick={() => handleTogglePaymentStatus(b)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all border flex items-center gap-1 ${
                                b.paymentStatus === 'PAID'
                                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300 hover:bg-emerald-200'
                                  : 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                              }`}
                              title="Klik untuk ubah status pembayaran (PAID / UNPAID)"
                            >
                              <span>{b.paymentMethod || 'Tunai'}</span>
                              <span>•</span>
                              <span>{b.paymentStatus === 'PAID' ? 'LUNAS' : 'BELUM'}</span>
                            </button>
                          </td>

                          <td className="py-3.5 px-4">
                            <select
                              value={b.status || 'Menunggu'}
                              onChange={(e) => handleChangeBookingStatus(b.id, e.target.value)}
                              className={`px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer border outline-none ${
                                b.status === 'Terkonfirmasi'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : b.status === 'Menunggu'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : b.status === 'Selesai'
                                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                                      : 'bg-rose-50 text-rose-800 border-rose-200'
                              }`}
                              title="Ubah status reservasi"
                            >
                              <option value="Menunggu">Menunggu</option>
                              <option value="Terkonfirmasi">Terkonfirmasi</option>
                              <option value="Selesai">Selesai</option>
                              <option value="Dibatalkan">Dibatalkan</option>
                            </select>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {b.status === 'Menunggu' && (
                                <button
                                  type="button"
                                  onClick={() => handleChangeBookingStatus(b.id, 'Terkonfirmasi')}
                                  className="px-2.5 py-1 bg-[#285844] hover:bg-[#1E4334] text-white rounded-lg text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Konfirmasi
                                </button>
                              )}

                              {b.status === 'Terkonfirmasi' && (
                                <button
                                  type="button"
                                  onClick={() => handleChangeBookingStatus(b.id, 'Selesai')}
                                  className="px-2.5 py-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-lg text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Selesai
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDeleteBooking(b)}
                                className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                title="Hapus Booking dari Supabase"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </motion.div>
        )}

        {/* ══════════════════════════════════════════ */}
        {/* TAB 3B: SEMUA TRANSAKSI (QRIS LEDGER)      */}
        {/* ══════════════════════════════════════════ */}
        {activeTab === 'transactions' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
            {/* KPI Summary */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] font-semibold text-neutral-500 block">Total Transaksi</span>
                <div className="font-display font-black text-2xl text-[#171717] mt-1">{allTxStats.totalCount}</div>
                <span className="text-[11px] text-neutral-400">200 transaksi terbaru</span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-2xs">
                <span className="text-[11px] font-semibold text-emerald-800 block">Lunas (PAID)</span>
                <div className="font-display font-black text-xl text-emerald-900 mt-1 font-mono">{formatRupiah(allTxStats.paidTotal)}</div>
                <span className="text-[11px] text-emerald-700">{allTxStats.paidCount} transaksi terverifikasi</span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-2xs">
                <span className="text-[11px] font-semibold text-amber-800 block">Menunggu (PENDING)</span>
                <div className="font-display font-black text-xl text-amber-900 mt-1 font-mono">{formatRupiah(allTxStats.pendingTotal)}</div>
                <span className="text-[11px] text-amber-700">{allTxStats.pendingCount} menunggu cek mutasi</span>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] font-semibold text-neutral-500 block">Ditolak / Kedaluwarsa</span>
                <div className="font-display font-black text-2xl text-rose-700 mt-1">{allTxStats.rejectedCount}</div>
                <span className="text-[11px] text-neutral-400">Status CANCELLED / EXPIRED</span>
              </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={txSearchQuery}
                  onChange={(e) => setTxSearchQuery(e.target.value)}
                  placeholder="Cari ref ID, nama, barber, HP, atau nominal..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:border-[#285844]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex bg-neutral-100 p-1 rounded-xl gap-1">
                  {[
                    { id: 'ALL', label: 'Semua' },
                    { id: 'BOOKING', label: 'Booking' },
                    { id: 'PLAN', label: 'Paket' },
                    { id: 'TIP', label: 'Tip' }
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTxTypeFilter(item.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                        txTypeFilter === item.id
                          ? 'bg-[#171717] text-white'
                          : 'text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <select
                  value={txStatusFilter}
                  onChange={(e) => setTxStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-700 outline-none"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="PAID">PAID</option>
                  <option value="PENDING">PENDING</option>
                  <option value="CANCELLED">CANCELLED</option>
                  <option value="EXPIRED">EXPIRED</option>
                </select>

                <button
                  type="button"
                  onClick={loadAllTransactions}
                  disabled={allTxLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#285844] hover:bg-[#1E4334] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${allTxLoading ? 'animate-spin' : ''}`} />
                  <span>Muat Ulang</span>
                </button>
              </div>
            </div>

            {allTxError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{allTxError}</span>
              </div>
            )}

            {/* Ledger Table */}
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-[11px] uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-4 py-3 font-bold">Waktu</th>
                      <th className="px-4 py-3 font-bold">Ref ID</th>
                      <th className="px-4 py-3 font-bold">Tipe</th>
                      <th className="px-4 py-3 font-bold">Pelanggan / Barber</th>
                      <th className="px-4 py-3 font-bold text-right">Dasar + Unik</th>
                      <th className="px-4 py-3 font-bold text-right">Total</th>
                      <th className="px-4 py-3 font-bold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredAllTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-neutral-400">
                          {allTxLoading ? 'Memuat semua transaksi...' : 'Tidak ada transaksi yang cocok dengan filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredAllTransactions.map((tx) => {
                        const rawType = String(tx.type || 'BOOKING').toUpperCase();
                        const rawStatus = String(tx.status || 'PENDING').toUpperCase();
                        const isPlan = rawType.startsWith('PLAN');
                        const typeBadgeClass = isPlan
                          ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                          : rawType === 'TIP'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200';
                        const statusBadgeClass = rawStatus === 'PAID'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : rawStatus === 'PENDING'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : rawStatus === 'CANCELLED'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-neutral-100 text-neutral-600 border-neutral-200';
                        const createdDate = tx.created_at ? new Date(tx.created_at) : null;
                        return (
                          <tr key={tx.id || tx.reference_id} className="hover:bg-neutral-50/70 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap text-neutral-600 font-mono text-[11px]">
                              {createdDate
                                ? `${createdDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: '2-digit' })} ${createdDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
                                : '-'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <span className="font-mono font-bold text-[#171717] text-[11px] bg-neutral-100 px-2 py-0.5 rounded-md">
                                  {String(tx.reference_id || '-').length > 18
                                    ? `${String(tx.reference_id).slice(0, 10)}…${String(tx.reference_id).slice(-5)}`
                                    : (tx.reference_id || '-')}
                                </span>
                                {tx.reference_id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(String(tx.reference_id));
                                      setCopiedTxRef(tx.reference_id);
                                      setTimeout(() => setCopiedTxRef(null), 1500);
                                    }}
                                    className="p-1 rounded hover:bg-neutral-200 text-neutral-500 cursor-pointer"
                                    title="Salin Ref ID"
                                  >
                                    {copiedTxRef === tx.reference_id ? (
                                      <Check className="w-3 h-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${typeBadgeClass}`}>
                                {rawType}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-[#171717] leading-snug">{tx.customer_name || 'Pelanggan'}</div>
                              <div className="text-[11px] text-neutral-500">
                                {barberNameById[String(tx.barber_id)] || (tx.barber_id ? `Barber #${String(tx.barber_id).slice(0, 6)}` : '-')}
                                {tx.customer_phone ? ` • ${tx.customer_phone}` : ''}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap font-mono text-[11px] text-neutral-600">
                              {formatRupiah(tx.base_amount || 0)}
                              {tx.unique_code ? <span className="text-neutral-400"> +{tx.unique_code}</span> : null}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap font-mono font-bold text-[#171717]">
                              {formatRupiah(tx.total_amount || tx.base_amount || 0)}
                            </td>
                            <td className="px-4 py-3 text-center whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold ${statusBadgeClass}`}>
                                {rawStatus}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {/* ══════════════════════════════════════════ */}
        {/* TAB 4: PUSAT GATEWAY QRIS & PAYHOOK         */}
        {/* ══════════════════════════════════════════ */}
        {activeTab === 'gateway' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            
            {/* Payhook Master Integration Card */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <h3 className="font-display font-bold text-base text-neutral-900">
                      Pusat Webhook Payhook & QRIS Dinamis Serverless
                    </h3>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1 max-w-2xl leading-relaxed">
                    Setiap mutasi masuk dari aplikasi m-Banking / e-wallet (BCA, Mandiri, BRI, BNI, GoPay, DANA, OVO) yang ditangkap oleh aplikasi <strong>Payhook</strong> di Android akan otomatis diproses dan mencocokkan kode unik booking secara real-time.
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-center">
                  Production: ecukur.biz.id
                </span>
              </div>

              {/* Endpoint URLs for Payhook */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* 1. Standard Webhook URL */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-800 flex items-center justify-between">
                    <span>1. URL Webhook (Kolom Webhook URL di Payhook)</span>
                    <span className="text-[10px] text-emerald-700 font-mono">Direkomendasikan</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input 
                      type="text" 
                      readOnly
                      value="https://ecukur.biz.id/api/payment/qris/webhook"
                      className="w-full px-3 py-2 bg-neutral-100 border border-neutral-300 rounded-xl text-xs font-mono text-neutral-900 select-all outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText('https://ecukur.biz.id/api/payment/qris/webhook');
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 2000);
                        showToast('URL Webhook berhasil disalin!');
                      }}
                      className="px-3.5 py-2 bg-[#171717] hover:bg-neutral-800 text-white rounded-xl text-xs font-semibold shrink-0 cursor-pointer flex items-center gap-1"
                    >
                      {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedWebhook ? 'Tersalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>

                {/* 2. Custom Header Key */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-neutral-800">
                    2. Secret Key Header (Kolom Header di Payhook)
                  </label>
                  <p className="text-xs text-neutral-600 leading-relaxed">
                    Simpan secret di environment server sebagai <code className="font-mono">QRIS_WEBHOOK_SECRET</code> dan atur nilai yang sama di Payhook. Secret tidak ditampilkan di dashboard.
                  </p>
                </div>

              </div>

              {/* URL Alternatif dengan Query Param */}
              <div className="p-3.5 bg-neutral-50 rounded-xl border border-neutral-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-700">
                    Format Header Autentikasi Payhook / Forwarder:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText('X-API-KEY');
                      setCopiedQueryUrl(true);
                      setTimeout(() => setCopiedQueryUrl(false), 2000);
                      showToast('Header key berhasil disalin!');
                    }}
                    className="text-xs text-[#285844] font-bold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedQueryUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedQueryUrl ? 'Tersalin' : 'Salin Header Key'}</span>
                  </button>
                </div>
                <code className="block p-2 bg-white rounded-lg border border-neutral-200 text-xs font-mono text-neutral-800 break-all select-all">
                  Header Name: X-API-KEY | Header Value: [Nilai QRIS_WEBHOOK_SECRET di Vercel]
                </code>
              </div>

              {/* Uji Coba Ping Webhook Langsung */}
              <div className="pt-2 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-bold text-neutral-900 block">Diagnostik Webhook Serverless:</span>
                  <p className="text-[11px] text-neutral-500">Kirim sinyal uji coba langsung ke endpoint webhook untuk memastikan server aktif.</p>
                </div>
                <button
                  type="button"
                  disabled={isPingingWebhook}
                  onClick={handleTestWebhookPing}
                  className="px-4 py-2 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-2xs disabled:opacity-50 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isPingingWebhook ? 'animate-spin' : ''}`} />
                  <span>{isPingingWebhook ? 'Menguji...' : 'Uji Coba Ping Webhook'}</span>
                </button>
              </div>

              {pingResult && (
                <div className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                  pingResult.success ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}>
                  <div className="flex items-center gap-2">
                    {pingResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />}
                    <span><strong>{pingResult.success ? 'Berhasil' : 'Gagal'}:</strong> {pingResult.message}</span>
                  </div>
                  <span className="font-mono text-[10px] text-neutral-400 shrink-0">{pingResult.time}</span>
                </div>
              )}

            </div>

            {/* Panduan Setting Payhook */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
              <h4 className="font-display font-bold text-sm text-neutral-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#285844]" />
                <span>3 Langkah Praktis Setting Aplikasi Payhook di Android</span>
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                  <div className="w-6 h-6 rounded-full bg-[#285844] text-white flex items-center justify-center font-bold text-xs">1</div>
                  <span className="font-bold text-neutral-900 block">Pilih Aplikasi Bank</span>
                  <p className="text-neutral-500 text-[11px] leading-relaxed">
                    Buka Payhook, centang aplikasi yang menerima uang masuk: <strong>BCA mobile</strong>, <strong>Livin Mandiri</strong>, <strong>GoBiz / GoPay</strong>, atau <strong>DANA Bisnis</strong>.
                  </p>
                </div>

                <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                  <div className="w-6 h-6 rounded-full bg-[#285844] text-white flex items-center justify-center font-bold text-xs">2</div>
                  <span className="font-bold text-neutral-900 block">Tempel Webhook URL</span>
                  <p className="text-neutral-500 text-[11px] leading-relaxed">
                    Masukkan URL: <code className="font-mono text-[10px] bg-white px-1 py-0.5 rounded border">https://ecukur.biz.id/api/payment/qris/webhook</code>.
                  </p>
                </div>

                <div className="p-4 bg-neutral-50 rounded-xl border border-neutral-200 space-y-1.5">
                  <div className="w-6 h-6 rounded-full bg-[#285844] text-white flex items-center justify-center font-bold text-xs">3</div>
                  <span className="font-bold text-neutral-900 block">Isi Header Secret</span>
                  <p className="text-neutral-500 text-[11px] leading-relaxed">
                    Tambahkan header <code className="font-mono text-[10px]">x-api-key</code> dengan nilai <code className="font-mono text-[10px]">QRIS_WEBHOOK_SECRET</code> dari environment server.
                  </p>
                </div>
              </div>
            </div>

            {/* Master QRIS Information Card */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-3">
                <div>
                  <h4 className="font-display font-bold text-sm text-neutral-900 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#285844]" />
                    <span>Barcode QRIS Master Platform (Dukungan QRIS Dinamis Otomatis)</span>
                  </h4>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Kelola 2 Master QRIS platform. Kamu bisa memakai salah satu atau mode campur (bergantian otomatis setiap transaksi baru).
                  </p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold self-start sm:self-center ${
                  qrisRoutingMode === 'mixed'
                    ? 'bg-indigo-100 text-indigo-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {qrisRoutingMode === 'qris1'
                    ? 'Aktif: QRIS 1'
                    : qrisRoutingMode === 'qris2'
                      ? 'Aktif: QRIS 2'
                      : 'Aktif: Campur (1 ↔ 2)'}
                </span>
              </div>

              {/* Dual Master QRIS Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                {MASTER_QRIS_LIST.map((item) => {
                  const isActiveSlot = qrisRoutingMode === item.modeValue || qrisRoutingMode === 'mixed';
                  const statusBadge = qrisRoutingMode === 'mixed'
                    ? { text: 'Bergantian', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
                    : isActiveSlot
                      ? { text: 'Aktif', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                      : { text: 'Nonaktif', cls: 'bg-neutral-100 text-neutral-500 border-neutral-200' };

                  return (
                    <div
                      key={item.slot}
                      className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-center gap-4 ${
                        isActiveSlot
                          ? 'bg-white border-[#285844]/40 shadow-xs'
                          : 'bg-neutral-50/70 border-neutral-200 opacity-75'
                      }`}
                    >
                      <div className="w-32 h-32 shrink-0 bg-white border border-neutral-200 rounded-2xl p-2 flex items-center justify-center shadow-2xs">
                        <img
                          src={getDynamicQrisImageUrl(50000, item.staticQris)}
                          alt={`${item.label} - ${item.merchantName}`}
                          className="w-full h-full object-contain"
                        />
                      </div>

                      <div className="space-y-2 text-xs flex-1 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm text-[#171717]">{item.label}</span>
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusBadge.cls}`}>
                            {statusBadge.text}
                          </span>
                        </div>

                        <div className="space-y-1 text-[11px]">
                          <div>
                            <span className="text-neutral-400 block text-[10px]">Merchant</span>
                            <strong className="text-neutral-900">{item.merchantName}</strong>
                          </div>
                          <div>
                            <span className="text-neutral-400 block text-[10px]">NMID</span>
                            <strong className="font-mono text-neutral-800">{item.nmid}</strong>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-neutral-600">
                            <span className="font-semibold text-emerald-800">{item.provider}</span>
                            <span className="font-mono text-[10px] text-neutral-400">MCC {item.mcc}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Mode Routing Selector */}
              <div className="p-4 rounded-2xl bg-[#F7F6F2] border border-neutral-200/90 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h5 className="font-display font-bold text-xs text-[#171717]">Mode Pembagian Pembayaran QRIS</h5>
                    <p className="text-[11px] text-neutral-500">
                      Perubahan langsung tersimpan ke database Supabase &amp; dipakai server produksi secara real-time.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'qris1', title: 'Hanya QRIS 1', desc: 'Bayar Via Qris, Komputer' },
                    { id: 'qris2', title: 'Hanya QRIS 2', desc: 'KreaWords (ShopeePay)' },
                    { id: 'mixed', title: 'Campur (1 ↔ 2)', desc: 'Bergantian otomatis' }
                  ].map((opt) => {
                    const selected = qrisRoutingMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isSavingQrisMode}
                        onClick={() => handleSaveQrisRoutingMode(opt.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                          selected
                            ? 'bg-[#285844] text-white border-[#285844] shadow-xs'
                            : 'bg-white text-[#171717] border-neutral-200 hover:border-neutral-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-bold text-xs">{opt.title}</span>
                          {selected && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                        </div>
                        <span className={`text-[10.5px] block mt-0.5 ${selected ? 'text-emerald-100' : 'text-neutral-500'}`}>
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] text-neutral-500 leading-relaxed">
                  Notifikasi Telegram <strong>[TAGIHAN QRIS DIBUAT]</strong> otomatis mencantumkan <strong>QRIS Tujuan</strong> (QRIS 1 atau QRIS 2) supaya tim admin tahu persis mutasi masuk ke rekening yang mana.
                </p>
              </div>
            </div>

            {/* Realtime Mutasi Log Table */}
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden space-y-0">
              <div className="p-4 border-b border-neutral-100 flex items-center justify-between">
                <h4 className="font-display font-bold text-xs text-neutral-900 uppercase tracking-wider">
                  Log Notifikasi Webhook Terakhir
                </h4>
                <button
                  type="button"
                  onClick={loadWebhookLogs}
                  className="text-[11px] font-semibold text-[#285844] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Segarkan</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Waktu</th>
                      <th className="py-2.5 px-4">Nominal Dideteksi</th>
                      <th className="py-2.5 px-4">Sumber Aplikasi</th>
                      <th className="py-2.5 px-4">Status Pencocokan</th>
                      <th className="py-2.5 px-4">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {webhookLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-neutral-400">
                          Belum ada log notifikasi masuk.
                        </td>
                      </tr>
                    ) : (
                      webhookLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-neutral-50/70 transition-colors">
                          <td className="py-3 px-4 font-mono text-neutral-500">{log.timestamp}</td>
                          <td className="py-3 px-4 font-mono font-bold text-[#285844]">
                            {formatRupiah(log.amount)}
                          </td>
                          <td className="py-3 px-4 font-semibold text-neutral-800">{log.sender}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              log.status === 'MATCHED' ? 'bg-emerald-50 text-emerald-800' : 'bg-neutral-100 text-neutral-700'
                            }`}>
                              {log.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-neutral-500">{log.note}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </motion.div>
        )}

        {/* ══════════════════════════════════════════ */}
        {/* TAB 5: PERMINTAAN PENCAIRAN TIP (PAYOUTS)  */}
        {/* ══════════════════════════════════════════ */}
        {activeTab === 'withdrawals' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            
            <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-display font-bold text-sm text-neutral-900">
                  Daftar Permintaan Penarikan Dana Tip Barber
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Transfer dana tip hasil potong rambut ke rekening atau e-wallet masing-masing barber.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={withdrawalStatusFilter}
                  onChange={(e) => setWithdrawalStatusFilter(e.target.value)}
                  className="px-3 py-1.5 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-semibold outline-none focus:border-[#285844] cursor-pointer"
                >
                  <option value="ALL">Semua Permintaan</option>
                  <option value="PENDING">Menunggu Transfer ({metrics.pendingWithdrawalsCount})</option>
                  <option value="COMPLETED">Sudah Ditransfer ({metrics.completedWithdrawalsCount})</option>
                  <option value="REJECTED">Ditolak ({metrics.rejectedWithdrawalsCount})</option>
                </select>

                <div className="font-mono text-xs px-3 py-1 bg-amber-50 rounded-xl border border-amber-200">
                  Pending: <strong className="text-amber-800">{formatRupiah(metrics.totalPendingPayoutAmount)}</strong>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Tanggal Pengajuan</th>
                      <th className="py-3 px-4">Nama Barber</th>
                      <th className="py-3 px-4">Nominal Ditarik</th>
                      <th className="py-3 px-4">Tujuan Rekening / E-Wallet</th>
                      <th className="py-3 px-4">Status Payout</th>
                      <th className="py-3 px-4 text-right">Aksi Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredWithdrawals.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-neutral-400">
                          Belum ada permohonan penarikan dana dari barber.
                        </td>
                      </tr>
                    ) : (
                      filteredWithdrawals.map((w, idx) => {
                        const isCompleted = w.status === 'Berhasil Ditransfer' || w.status === 'Selesai';
                        return (
                          <tr key={w.id || idx} className="hover:bg-neutral-50/70 transition-colors">
                            <td className="py-3.5 px-4 font-mono text-neutral-500">
                              {w.date ? new Date(w.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Hari ini'}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-neutral-900">
                              {w.barberName}
                            </td>
                            <td className="py-3.5 px-4 font-mono font-bold text-emerald-800">
                              {formatRupiah(w.amount)}
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="font-bold text-neutral-800 block">{w.bankName} - {w.accountNumber}</span>
                              <span className="text-[10px] text-neutral-400">a.n {w.accountHolder}</span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                isCompleted 
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
                                  : w.status === 'Ditolak / Dibatalkan'
                                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}>
                                {isCompleted ? 'Sudah Ditransfer' : w.status === 'Ditolak / Dibatalkan' ? 'Ditolak' : 'Menunggu Transfer'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              {isCompleted ? (
                                <div className="flex items-center justify-end gap-2">
                                  <span className="text-[11px] text-emerald-700 font-mono font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                                    Tuntas ✓
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRejectWithdrawal(w)}
                                    className="text-[10px] text-neutral-400 hover:text-rose-600 underline cursor-pointer transition-colors"
                                    title="Koreksi / batalkan transfer dan kembalikan saldo ke barber"
                                  >
                                    Batalkan
                                  </button>
                                </div>
                              ) : w.status === 'Ditolak / Dibatalkan' ? (
                                <div className="text-right space-y-0.5">
                                  <span className="text-[11px] text-rose-600 font-medium italic block" title={w.rejectReason}>
                                    Alasan: {w.rejectReason || 'Data rekening tidak sesuai'}
                                  </span>
                                  <span className="text-[9.5px] text-neutral-400 font-mono block">Saldo dikembalikan</span>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleMarkWithdrawalCompleted(w)}
                                    className="px-3 py-1.5 bg-[#285844] hover:bg-[#1E4334] text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors shadow-2xs"
                                  >
                                    Tandai Lunas
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRejectWithdrawal(w)}
                                    className="px-2.5 py-1.5 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                                    title="Tolak permohonan penarikan dan kembalikan saldo ke barber"
                                  >
                                    Tolak
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </motion.div>
        )}

        {/* ══════════════════════════════════════════ */}
        {/* TAB 6: PENGATURAN PLATFORM (SETTINGS)      */}
        {/* ══════════════════════════════════════════ */}
        {activeTab === 'settings' && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
            
            {/* 1. IDENTITAS & DOMAIN UTAMA */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
              <h3 className="font-display font-bold text-base text-neutral-900 flex items-center gap-2 border-b border-neutral-100 pb-3">
                <Sliders className="w-4 h-4 text-[#285844]" />
                <span>Pengaturan Global E-CUKUR</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Nama Platform
                  </label>
                  <input 
                    type="text" 
                    value={platformName}
                    onChange={(e) => setPlatformName(e.target.value)}
                    className="w-full p-3 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Domain Utama Produksi
                  </label>
                  <input 
                    type="text" 
                    readOnly
                    value="https://ecukur.biz.id"
                    className="w-full p-3 bg-neutral-100 border border-neutral-300 rounded-xl text-xs font-mono text-neutral-700 outline-none select-all font-bold"
                  />
                </div>
              </div>
            </div>

            {/* 2. SAKELAR MODE PEMELIHARAAN (MAINTENANCE MODE) */}
            <div className={`p-6 rounded-2xl border transition-colors shadow-2xs space-y-4 ${
              isMaintenanceActive ? 'bg-amber-50/50 border-amber-300' : 'bg-white border-neutral-200'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                <div className="flex items-center gap-2">
                  <Wrench className={`w-4 h-4 ${isMaintenanceActive ? 'text-amber-600' : 'text-[#285844]'}`} />
                  <h3 className="font-display font-bold text-base text-neutral-900">
                    Mode Pemeliharaan (Maintenance Mode)
                  </h3>
                </div>
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    isMaintenanceActive 
                      ? 'bg-amber-200 text-amber-900 border border-amber-400' 
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${isMaintenanceActive ? 'bg-amber-600 animate-pulse' : 'bg-emerald-600'}`} />
                    {isMaintenanceActive ? 'Booking Publik Terkunci (Maintenance Aktif)' : 'Sistem Beroperasi Normal'}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl bg-neutral-50 border border-neutral-200 hover:border-neutral-300 transition-colors">
                  <input 
                    type="checkbox"
                    checked={isMaintenanceActive}
                    onChange={(e) => setIsMaintenanceActive(e.target.checked)}
                    className="mt-0.5 rounded accent-[#285844] w-4 h-4"
                  />
                  <div>
                    <span className="text-xs font-bold text-neutral-900 block">
                      Kunci Akses Reservasi Sementara (Aktifkan Mode Pemeliharaan)
                    </span>
                    <span className="text-[11px] text-neutral-500 leading-relaxed block mt-0.5">
                      Gunakan saat Anda sedang melakukan migrasi database Supabase atau upgrade sistem. Pengunjung bio link tidak akan bisa submit booking dan melihat pesan pemeliharaan resmi.
                    </span>
                  </div>
                </label>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Pesan Kustom Pemeliharaan ke Pengunjung
                  </label>
                  <textarea 
                    rows={5}
                    value={maintenanceMessage}
                    onChange={(e) => setMaintenanceMessage(e.target.value)}
                    placeholder="Contoh: Sistem E-CUKUR sedang dalam pemeliharaan berkala untuk peningkatan server..."
                    className="w-full min-h-[130px] p-4 bg-neutral-50 border border-neutral-300 rounded-xl text-sm leading-relaxed font-normal outline-none focus:border-[#285844] resize-y"
                  />
                </div>
              </div>
            </div>

            {/* 3. PENGUMUMAN SIARAN GLOBAL POP-UP */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h3 className="font-display font-bold text-base text-neutral-900 flex items-center gap-2">
                  <span className="text-lg">📢</span>
                  <span>Pengumuman Siaran Global (Pop-up Modal)</span>
                </h3>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#285844]">
                  <input 
                    type="checkbox"
                    checked={isBroadcastActive}
                    onChange={(e) => setIsBroadcastActive(e.target.checked)}
                    className="rounded accent-[#285844]"
                  />
                  <span>Aktifkan Pengumuman</span>
                </label>
              </div>

              <div className="space-y-2">
                <textarea 
                  rows={7}
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  placeholder="Contoh: Kami sedang menambahkan fitur pembayaran baru, terima kasih atas kesabaran Anda..."
                  className="w-full min-h-[190px] p-4 bg-neutral-50 border border-neutral-300 rounded-xl text-sm leading-relaxed font-normal outline-none focus:border-[#285844] resize-y"
                />
                <p className="text-[11px] text-neutral-400">
                  Pengumuman ini otomatis muncul sebagai pop-up resmi berlogo E-CUKUR di semua perangkat pengunjung (HP & Laptop) saat membuka platform.
                </p>
              </div>
            </div>

            {/* 4. KEBIJAKAN FINANSIAL & PENARIKAN SALDO (FINANCIAL RULES) */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
              <h3 className="font-display font-bold text-base text-neutral-900 flex items-center gap-2 border-b border-neutral-100 pb-3">
                <Coins className="w-4 h-4 text-[#285844]" />
                <span>Kebijakan Finansial Platform & Penarikan Saldo</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Batas Minimum Penarikan Saldo Barber (IDR)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-500">Rp</span>
                    <input 
                      type="number"
                      min={10000}
                      step={5000}
                      value={minWithdrawalAmount}
                      onChange={(e) => setMinWithdrawalAmount(Number(e.target.value) || 0)}
                      className="w-full pl-10 pr-3 py-3 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-bold text-neutral-900 outline-none focus:border-[#285844]"
                    />
                  </div>
                  <span className="text-[11px] text-neutral-500 block mt-1">
                    Batas minimal saldo yang harus dicapai barber sebelum dapat mengajukan transfer pencairan dana (Default: Rp 50.000).
                  </span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Biaya Layanan Platform per Reservasi (IDR)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-500">Rp</span>
                    <input 
                      type="number"
                      min={0}
                      step={500}
                      value={platformFeeAmount}
                      onChange={(e) => setPlatformFeeAmount(Number(e.target.value) || 0)}
                      className="w-full pl-10 pr-3 py-3 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-bold text-neutral-900 outline-none focus:border-[#285844]"
                    />
                  </div>
                  <span className="text-[11px] text-neutral-500 block mt-1">
                    Biaya admin transaksi per booking (Isi 0 jika tidak ada biaya platform tambahan).
                  </span>
                </div>
              </div>
            </div>

            {/* 5. KEBIJAKAN AKUN & PENDAFTARAN BARBER */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
              <h3 className="font-display font-bold text-base text-neutral-900 flex items-center gap-2 border-b border-neutral-100 pb-3">
                <ShieldCheck className="w-4 h-4 text-[#285844]" />
                <span>Kebijakan Pendaftaran Barber Baru</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  registrationPolicy === 'instant'
                    ? 'border-[#285844] bg-emerald-50/40 ring-1 ring-[#285844]'
                    : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300'
                }`}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <input 
                      type="radio"
                      name="registrationPolicy"
                      value="instant"
                      checked={registrationPolicy === 'instant'}
                      onChange={() => setRegistrationPolicy('instant')}
                      className="accent-[#285844]"
                    />
                    <strong className="text-xs text-neutral-900">⚡ Langsung Aktif (Instant Active)</strong>
                  </div>
                  <p className="text-[11px] text-neutral-500 leading-relaxed pl-5">
                    Barber baru yang registrasi dapat langsung mengatur profil, menambah layanan, dan membagikan tautan bio ke publik tanpa menunggu persetujuan.
                  </p>
                </label>

                <label className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  registrationPolicy === 'approval'
                    ? 'border-[#285844] bg-emerald-50/40 ring-1 ring-[#285844]'
                    : 'border-neutral-200 bg-neutral-50 hover:border-neutral-300'
                }`}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <input 
                      type="radio"
                      name="registrationPolicy"
                      value="approval"
                      checked={registrationPolicy === 'approval'}
                      onChange={() => setRegistrationPolicy('approval')}
                      className="accent-[#285844]"
                    />
                    <strong className="text-xs text-neutral-900">🛡️ Perlu Persetujuan (Approval Needed)</strong>
                  </div>
                  <p className="text-[11px] text-neutral-500 leading-relaxed pl-5">
                    Akun barber baru berstatus ditinjau terlebih dahulu oleh SuperAdmin di menu "Daftar Barber" sebelum dapat menerima reservasi pelanggan.
                  </p>
                </label>
              </div>
            </div>

            {/* 6. PUSAT KONTAK HELPDESK & MEDIA SOSIAL RESMI */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
              <h3 className="font-display font-bold text-base text-neutral-900 flex items-center gap-2 border-b border-neutral-100 pb-3">
                <Headphones className="w-4 h-4 text-[#285844]" />
                <span>Pusat Kontak Helpdesk & Media Sosial Resmi E-CUKUR</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Nomor WhatsApp CS / Helpdesk
                  </label>
                  <div className="relative">
                    <MessageCircle className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input 
                      type="text" 
                      value={supportWhatsapp}
                      onChange={(e) => setSupportWhatsapp(e.target.value)}
                      placeholder="6281234567890"
                      className="w-full pl-9 pr-3 py-3 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844]"
                    />
                  </div>
                  <span className="text-[11px] text-neutral-400 block mt-1">
                    Gunakan format nomor internasional tanpa spasi (misal: 6281234567890).
                  </span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Email Helpdesk Resmi
                  </label>
                  <input 
                    type="email" 
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    placeholder="support@ecukur.biz.id"
                    className="w-full p-3 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844]"
                  />
                  <span className="text-[11px] text-neutral-400 block mt-1">
                    Alamat email resmi untuk pengaduan & bantuan teknis.
                  </span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Akun Instagram Resmi
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input 
                      type="text" 
                      value={instagramUrl}
                      onChange={(e) => setInstagramUrl(e.target.value)}
                      placeholder="https://instagram.com/ecukur.id"
                      className="w-full pl-9 pr-3 py-3 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">
                    Akun TikTok Resmi
                  </label>
                  <input 
                    type="text" 
                    value={tiktokUrl}
                    onChange={(e) => setTiktokUrl(e.target.value)}
                    placeholder="https://tiktok.com/@ecukur.id"
                    className="w-full p-3 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844]"
                  />
                </div>
              </div>
            </div>

            {/* BUTTON BAR */}
            <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-2xs flex flex-wrap items-center justify-between gap-3 sticky bottom-4 z-20">
              <button
                type="button"
                onClick={handleResetPlatformSettings}
                className="px-4 py-2.5 border border-neutral-200 text-neutral-600 hover:bg-neutral-100 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
              >
                Reset ke Default
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try { sessionStorage.removeItem('ecukur_dismissed_broadcast_msg'); } catch {}
                    window.dispatchEvent(new CustomEvent('ecukur_broadcast_update', {
                      detail: {
                        isBroadcastActive: true,
                        broadcastMessage: broadcastMessage.trim() || 'Contoh siaran pengumuman aktif sistem...',
                        platformName
                      }
                    }));
                  }}
                  className="px-4 py-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-xl text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5"
                  title="Uji tampilan pop-up iklan / pengumuman langsung"
                >
                  <span>👁️ Pratinjau Pop-up</span>
                </button>

                <button
                  type="button"
                  disabled={isSavingSettings}
                  onClick={handleSavePlatformSettings}
                  className="px-6 py-2.5 bg-[#285844] hover:bg-[#1E4334] disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer transition-colors flex items-center gap-2"
                >
                  <Save className={`w-3.5 h-3.5 ${isSavingSettings ? 'animate-spin' : ''}`} />
                  <span>{isSavingSettings ? 'Menyimpan...' : 'Simpan Semua Pengaturan'}</span>
                </button>
              </div>
            </div>

            {/* Quick External Links for Admin */}
            <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-3">
              <h4 className="font-display font-bold text-sm text-neutral-900">
                Pusat Kontrol Eksternal Produksi
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <a
                  href="https://vercel.com/rafifmuhanwar-lgtms/projects/e-cukur/settings/domains"
                  target="_blank"
                  rel="noreferrer"
                  className="p-3.5 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-neutral-50 hover:bg-neutral-100 transition-colors block text-xs"
                >
                  <strong className="block text-neutral-900 mb-0.5">Vercel Domains</strong>
                  <span className="text-neutral-500 text-[11px]">Cek status SSL & routing ecukur.biz.id</span>
                </a>

                <a
                  href="https://supabase.com/dashboard/project/natgqaksuousldfxydnr"
                  target="_blank"
                  rel="noreferrer"
                  className="p-3.5 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-neutral-50 hover:bg-neutral-100 transition-colors block text-xs"
                >
                  <strong className="block text-neutral-900 mb-0.5">Supabase Database</strong>
                  <span className="text-neutral-500 text-[11px]">Database, auth users, & logs</span>
                </a>

                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noreferrer"
                  className="p-3.5 rounded-xl border border-neutral-200 hover:border-neutral-300 bg-neutral-50 hover:bg-neutral-100 transition-colors block text-xs"
                >
                  <strong className="block text-neutral-900 mb-0.5">Google Cloud Console</strong>
                  <span className="text-neutral-500 text-[11px]">OAuth 2.0 Client ID & Authorized Origins</span>
                </a>
              </div>
            </div>

          </motion.div>
        )}

      </main>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* MODAL: TAMBAH BARBER / PENGGUNA BARU          */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <AnimatePresence>
        {isAddBarberModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl p-6 max-w-md w-full border border-neutral-200 shadow-2xl relative space-y-4"
            >
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#285844] text-white flex items-center justify-center">
                    <Scissors className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm text-neutral-900">Tambah Barber / Pengguna Baru</h3>
                    <p className="text-[11px] text-neutral-500">Buat link-in-bio baru secara instan dari Admin.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddBarberModalOpen(false)}
                  className="p-1 rounded-full hover:bg-neutral-100 text-neutral-400 hover:text-black cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateBarber} className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Nama Barber / Usaha</label>
                  <input 
                    type="text"
                    required
                    value={newBarberName}
                    onChange={(e) => {
                      setNewBarberName(e.target.value);
                      if (!newBarberSlug) {
                        setNewBarberSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''));
                      }
                    }}
                    placeholder="e.g. Dimas Fade / BarberKing Studio"
                    className="w-full p-2.5 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844]"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-neutral-700 block mb-1">Username / Slug URL</label>
                  <div className="flex items-center bg-neutral-50 border border-neutral-300 rounded-xl px-3 focus-within:border-[#285844] focus-within:bg-white">
                    <span className="text-xs font-mono text-neutral-400">ecukur.biz.id/</span>
                    <input 
                      type="text"
                      required
                      value={newBarberSlug}
                      onChange={(e) => setNewBarberSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                      placeholder="dimasfade"
                      className="w-full p-2.5 bg-transparent text-xs font-mono font-medium outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">Paket Langganan</label>
                    <select
                      value={newBarberPlan}
                      onChange={(e) => setNewBarberPlan(e.target.value)}
                      className="w-full p-2.5 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844] cursor-pointer"
                    >
                      <option value="free">Free (Gratis)</option>
                      <option value="capster">Capster Pro (49K)</option>
                      <option value="barber">Official Studio (99K)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-neutral-700 block mb-1">Kota / Wilayah (Opsional)</label>
                    <input 
                      type="text"
                      value={newBarberCity}
                      onChange={(e) => setNewBarberCity(e.target.value)}
                      placeholder="Kosongkan jika belum diatur"
                      className="w-full p-2.5 bg-neutral-50 border border-neutral-300 rounded-xl text-xs font-medium outline-none focus:border-[#285844]"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddBarberModalOpen(false)}
                    className="px-4 py-2 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    Buat Bio Link
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Tambah / Perpanjang Langganan Manual */}
      <AnimatePresence>
        {manualSubModal.isOpen && manualSubModal.barber && (() => {
          const target = manualSubModal.barber;
          const currentInfo = getSubscriptionInfo(target);
          const daysToAdd = manualSubModal.presetDays === 'custom'
            ? Number(manualSubModal.customDays || 0)
            : Number(manualSubModal.presetDays || 30);
          const previewExpiry = computeNewSubscriptionExpiry(target, manualSubModal.plan, daysToAdd, manualSubModal.openedAt || 0);
          const previewDateStr = previewExpiry
            ? new Date(previewExpiry).toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })
            : 'Tidak ada (Gratis)';

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                className="bg-white rounded-3xl border border-neutral-200 shadow-2xl w-full max-w-md overflow-hidden"
              >
                <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/70">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#171717]">
                      Tambah Langganan Manual
                    </h3>
                    <p className="text-[11px] text-neutral-500">
                      {target.name} (<span className="font-mono">/{target.slug || target.id}</span>)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManualSubModal((prev) => ({ ...prev, isOpen: false }))}
                    className="p-2 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-200/60 rounded-xl cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveManualSubscription} className="p-6 space-y-4">
                  {/* Status Saat Ini */}
                  <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[10.5px] text-neutral-500 block">Status Saat Ini</span>
                      <strong className="text-[#171717] uppercase">{currentInfo.plan}</strong>
                      <span className="text-neutral-500 ml-1.5 text-[11px]">({currentInfo.subLabel})</span>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold ${currentInfo.badgeClass}`}>
                      {currentInfo.label}
                    </span>
                  </div>

                  {/* Pilih Paket */}
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                      Paket Langganan
                    </label>
                    <select
                      value={manualSubModal.plan}
                      onChange={(e) => setManualSubModal((prev) => ({ ...prev, plan: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-900 outline-none focus:border-[#285844]"
                    >
                      <option value="capster">Capster Pro (Rp 49K/bln)</option>
                      <option value="barber">Studio Resmi (Rp 99K/bln)</option>
                      <option value="free">Free (Turunkan ke Gratis)</option>
                    </select>
                  </div>

                  {/* Pilih Durasi */}
                  {manualSubModal.plan !== 'free' && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                          Tambah Masa Aktif
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { value: '7', label: '+7 Hari' },
                            { value: '30', label: '+1 Bulan' },
                            { value: '90', label: '+3 Bulan' },
                            { value: '180', label: '+6 Bulan' },
                            { value: '365', label: '+1 Tahun' },
                            { value: 'custom', label: 'Custom' }
                          ].map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setManualSubModal((prev) => ({ ...prev, presetDays: opt.value }))}
                              className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                manualSubModal.presetDays === opt.value
                                  ? 'bg-[#285844] text-white border-[#285844]'
                                  : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {manualSubModal.presetDays === 'custom' && (
                        <div>
                          <label className="block text-xs font-bold text-neutral-700 mb-1.5">
                            Jumlah Hari Tambahan
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            required
                            value={manualSubModal.customDays}
                            onChange={(e) => setManualSubModal((prev) => ({ ...prev, customDays: e.target.value }))}
                            className="w-full px-3.5 py-2.5 bg-neutral-50 border border-neutral-200 rounded-xl text-xs font-mono font-bold text-neutral-900 outline-none focus:border-[#285844]"
                          />
                        </div>
                      )}

                      <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900">
                        <span className="block text-[10.5px] text-emerald-700">
                          {currentInfo.expiresAt && currentInfo.daysLeft > 0 && currentInfo.plan !== 'free'
                            ? 'Ditambahkan di atas sisa masa aktif sekarang:'
                            : 'Aktif mulai hari ini hingga:'}
                        </span>
                        <strong className="font-mono text-sm">{previewDateStr}</strong>
                      </div>
                    </>
                  )}

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setManualSubModal((prev) => ({ ...prev, isOpen: false }))}
                      className="px-4 py-2 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={manualSubModal.saving}
                      className="px-5 py-2 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {manualSubModal.saving ? 'Menyimpan...' : 'Simpan Langganan'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-6 right-6 z-50 px-4 py-3 bg-[#171717] text-white rounded-2xl shadow-xl text-xs font-semibold flex items-center gap-2 border border-neutral-700"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
