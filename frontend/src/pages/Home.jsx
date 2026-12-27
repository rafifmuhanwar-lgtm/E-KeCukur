import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Scissors, 
  User, 
  MapPin, 
  Check, 
  Sparkles, 
  ChevronDown, 
  Menu, 
  X, 
  ArrowRight,
  Calendar,
  BarChart2,
  Store,
  Crown,
  Download,
  QrCode,
  Ticket,
  Users
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import Logo from '../components/Logo';
import HomeEditorialBg from '../components/HomeEditorialBg';
import BarberPole from '../components/BarberPole';
import { useStore } from '../store';
import { getAppDomain } from '../lib/domain';

const CURRENT_YEAR = new Date().getFullYear();

export default function Home() {
  const appDomain = getAppDomain();
  const navigate = useNavigate();
  const authUser = useStore((state) => state.authUser);
  const isLoggedIn = Boolean(authUser);

  const handleCreatePageAction = () => {
    if (isLoggedIn) {
      navigate('/barber/dashboard');
    } else {
      navigate('/login');
    }
  };

  // Navigation state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headerVisible, setHeaderVisible] = useState(true);
  const headerVisibleRef = useRef(true);

  // Lock body scroll when mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [mobileMenuOpen]);

  // Smooth scroll handler for anchor links
  const handleNavClick = (e, targetId) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const element = document.getElementById(targetId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const isHeaderShown = headerVisible || mobileMenuOpen;

  useEffect(() => {
    if (mobileMenuOpen) {
      return undefined;
    }

    const updateHeaderVisibility = (visible) => {
      if (headerVisibleRef.current !== visible) {
        headerVisibleRef.current = visible;
        setHeaderVisible(visible);
      }
    };

    let previousScrollY = window.scrollY;
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const scrollDifference = currentScrollY - previousScrollY;

      if (currentScrollY <= 80) {
        updateHeaderVisibility(true);
      } else if (scrollDifference > 8) {
        updateHeaderVisibility(false);
      } else if (scrollDifference < -8) {
        updateHeaderVisibility(true);
      }

      previousScrollY = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [mobileMenuOpen]);

  // Username Claim / Hero state
  const [usernameInput, setUsernameInput] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [usernameSuccess, setUsernameSuccess] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState('free');
  const [billingDuration, setBillingDuration] = useState(1); // 1 | 3 | 6 | 12 bulan

  // Multi-durasi bundling resmi
  const PRICING_BUNDLES = {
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

  // Live Product Preview Persona Tab
  const [previewPersona, setPreviewPersona] = useState('reza'); // 'reza' | 'studio' | 'asgar'

  // FAQ Accordion State
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  // Handle Username validation
  const handleUsernameChange = (e) => {
    const val = e.target.value.toLowerCase().replace(/\s+/g, '-');
    setUsernameInput(val);
    setUsernameSuccess(false);

    if (!val) {
      setUsernameError('');
      return;
    }

    if (val.length < 3) {
      setUsernameError('Username minimal 3 karakter');
    } else if (!/^[a-z0-9_-]+$/.test(val)) {
      setUsernameError('Hanya huruf kecil, angka, tanda hubung (-) dan garis bawah (_)');
    } else {
      setUsernameError('');
    }
  };

  const handleClaimSubmit = (e) => {
    e.preventDefault();
    if (!usernameInput.trim()) {
      setUsernameError('Ketik username yang kamu inginkan');
      return;
    }
    if (usernameInput.trim().length < 3) {
      setUsernameError('Username minimal 3 karakter');
      return;
    }
    if (!/^[a-z0-9_-]+$/.test(usernameInput.trim())) {
      setUsernameError('Karakter tidak valid');
      return;
    }

    setUsernameSuccess(true);
    // Navigate to register flow with prefilled slug
    setTimeout(() => {
      navigate(`/daftar?slug=${usernameInput.trim()}${selectedPlan && selectedPlan !== 'free' ? `&plan=${selectedPlan}` : ''}`);
    }, 400);
  };


  // Persona Preview Data
  const PERSONAS = {
    reza: {
      id: 'reza',
      badge: 'Capster Mandiri',
      name: 'Reza Fade',
      handle: '@reza',
      photo: 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?q=80&w=600&auto=format&fit=crop',
      bio: 'Senior Barber spesialis Classic Cut, Fade & Taper. Berpengalaman melayani pelanggan setia dengan hasil potongan presisi.',
      location: 'Grand Commercial Hub Blok R-12',
      schedule: 'Buka 10:00 - 21:00 • Siap Booking',
      services: [
        { name: 'Gentleman Cut & Wash', price: 'Rp 50.000', time: '45m' },
        { name: 'Signature Fade & Lineup', price: 'Rp 75.000', time: '60m' },
        { name: 'Hot Towel Beard Shave', price: 'Rp 45.000', time: '30m' }
      ],
      haircuts: [
        { name: 'Low Taper Fade', img: 'https://images.unsplash.com/photo-1593702275687-f8b402bf1fb5?q=80&w=400' },
        { name: 'Textured Crop', img: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?q=80&w=400' }
      ],
      whatsapp: '6281234567890'
    },
    studio: {
      id: 'studio',
      badge: 'Barbershop Modern',
      name: 'E Cukur Flagship Studio',
      handle: '@ecukur.studio',
      photo: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?q=80&w=600&auto=format&fit=crop',
      bio: 'Modern barbershop lounge dengan 4 master capster bersertifikasi. Kopi gratis & pendingin ruangan.',
      location: 'Commercial Center, Central Studio',
      schedule: 'Buka 10:00 - 21:00 • Siap Booking',
      services: [
        { name: 'Executive Grooming Package', price: 'Rp 100.000', time: '60m' },
        { name: 'Korean Two-Block Perm', price: 'Rp 150.000', time: '90m' },
        { name: 'Smokey Ash Hair Coloring', price: 'Rp 180.000', time: '120m' }
      ],
      haircuts: [
        { name: 'Two-Block Perm', img: 'https://images.unsplash.com/photo-1621605815971-fbc98d665033?q=80&w=400' },
        { name: 'Side Part Pompadour', img: 'https://images.unsplash.com/photo-1621644158485-649016e3eb3b?q=80&w=400' }
      ],
      whatsapp: '6281234567891'
    },
    asgar: {
      id: 'asgar',
      badge: 'Pangkas Tradisional',
      name: 'Pangkas Rambut Asgar Putra Sunda',
      handle: '@asgar.putrasunda',
      photo: 'https://images.unsplash.com/photo-1534723328310-e82dad3ee43f?q=80&w=600&auto=format&fit=crop',
      bio: 'Keahlian cukur turun-temurun asli Garut. Rapi, teliti, pijat kepala tradisional, dan harga merakyat.',
      location: 'Jl. Boulevard Raya Galaxy No. 8',
      schedule: 'Buka 08:30 - 22:00 • Siap Booking',
      services: [
        { name: 'Pangkas Dewasa + Pijat Leher', price: 'Rp 30.000', time: '30m' },
        { name: 'Pangkas Anak Sekolah', price: 'Rp 25.000', time: '25m' },
        { name: 'Cukur Kumis & Jenggot Halus', price: 'Rp 15.000', time: '15m' }
      ],
      haircuts: [
        { name: 'Rapi TNI / Polri Clean Cut', img: 'https://images.unsplash.com/photo-1517832606299-7ae9b720a186?q=80&w=400' },
        { name: 'Mandarin Belah Samping', img: 'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?q=80&w=400' }
      ],
      whatsapp: '6281234567892'
    }
  };

  const activeData = PERSONAS[previewPersona];

  // FAQ List
  const FAQS = [
    {
      q: 'Apa itu E Cukur?',
      a: `E Cukur adalah platform profil digital dan sistem booking mandiri khusus untuk industri pangkas rambut & barbershop di Indonesia. Melalui satu link (contoh: ${appDomain}/namamu), pelanggan bisa melihat portfolio, tarif layanan, memilih jadwal booking langsung di web, atau menghubungi barber.`
    },
    {
      q: 'Apakah E Cukur gratis untuk digunakan?',
      a: 'Ya, paket dasar E Cukur sepenuhnya gratis selamanya. Kamu bisa membuat profil publik, menampilkan menu layanan dan harga, mengunggah portfolio foto, serta menerima reservasi booking jadwal pelanggan tanpa biaya langganan.'
    },
    {
      q: 'Apakah saya harus memiliki barbershop fisik untuk mendaftar?',
      a: 'Tidak. E Cukur dirancang untuk capster mandiri, barber panggilan (home service), pengusaha pangkas rambut tradisional (ASGAR), maupun barbershop modern dengan banyak capster.'
    },
    {
      q: 'Bisakah capster karyawan barbershop memiliki link profil sendiri?',
      a: 'Tentu bisa. Setiap capster dapat membangun personal branding masing-masing. Pelanggan langganan bisa langsung melihat portofolio karyamu dan melakukan booking jadwal langsung ke link profilmu.'
    },
    {
      q: 'Bagaimana cara pelanggan booking jadwal cukur?',
      a: 'Pelanggan cukup membuka link profilmu, klik "Pilih Jam & Booking", pilih layanan, tanggal, dan jam yang masih tersedia. Pesanan langsung tercatat otomatis di Dashboard Barber secara realtime tanpa wajib chat manual, dengan opsi notifikasi WhatsApp jika dibutuhkan.'
    },
    {
      q: 'Bagaimana cara membagikan link profil ke pelanggan?',
      a: `Cukup salin alamat profilmu (misal: ${appDomain}/reza) dan tempel di bio Instagram, bio TikTok, status WhatsApp, atau cetak kode QR di kartu nama bisnismu.`
    },
    {
      q: 'Apakah saya bisa mengubah informasi dan harga layanan kapan saja?',
      a: 'Ya, seluruh informasi seperti foto profil, daftar harga layanan, dan jam operasional / ketersediaan jadwal dapat diperbarui sewaktu-waktu melalui dashboard akun barber.'
    },
    {
      q: 'Bagaimana sistem pembayaran QRIS & tiket pelanggan bekerja?',
      a: 'Pelanggan melakukan pembayaran via QRIS dan dapat mengunggah bukti transfer langsung di halaman reservasi. Setelah pembayaran terverifikasi, pelanggan otomatis mendapatkan Booking Pass digital yang dapat diunduh sebagai gambar PNG atau JPG.'
    },
    {
      q: 'Apakah barbershop bisa mencatat pelanggan yang datang langsung (walk-in)?',
      a: 'Bisa. Melalui fitur Kasir Walk-in POS di Dashboard Barber, kasir atau pemilik studio dapat mencatat pelanggan walk-in beserta pilihan capsternya. Jadwal capster akan langsung tersinkronisasi dua arah dengan sistem booking online agar tidak terjadi jadwal ganda.'
    },
    {
      q: 'Bagaimana cara kerja layanan panggilan (Home Service)?',
      a: 'Barber dapat mengaktifkan mode Home Service dan mengatur tarif jarak dari studio. Saat memesan, pelanggan cukup menandai titik lokasi pada peta interaktif dan sistem akan menghitung jarak tempuh serta biaya transport secara otomatis.'
    }
  ];

  return (
    <div className="relative min-h-screen bg-[#F8F7F0] text-[#202520] font-sans antialiased selection:bg-[#174F3B] selection:text-white overflow-x-clip">
      <HomeEditorialBg />
      <div className="relative z-10">
      
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 1. NAVIGATION BAR ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <motion.nav
        initial={false}
        animate={{
          y: isHeaderShown ? '0%' : '-110%',
          opacity: isHeaderShown ? 1 : 0,
        }}
        transition={{ type: 'tween', duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-0 z-50 bg-[#F8F7F0]/90 backdrop-blur-md border-b border-neutral-200/60"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between">
          
          {/* Official Brand Logo */}
          <a href="#" className="flex items-center group py-1">
            <Logo variant="horizontal" size="md" />
          </a>

          {/* Desktop Nav Links */}
          <div className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-600">
            <a href="#fitur" onClick={(e) => handleNavClick(e, 'fitur')} className="hover:text-[#171717] transition-colors">Fitur</a>
            <a href="#cara-kerja" onClick={(e) => handleNavClick(e, 'cara-kerja')} className="hover:text-[#171717] transition-colors">Cara Kerja</a>
            <a href="#untuk-barber" onClick={(e) => handleNavClick(e, 'untuk-barber')} className="hover:text-[#171717] transition-colors">Capster & Barber</a>
            <a href="#harga" onClick={(e) => handleNavClick(e, 'harga')} className="hover:text-[#171717] transition-colors">Harga</a>
            <a href="#faq" onClick={(e) => handleNavClick(e, 'faq')} className="hover:text-[#171717] transition-colors">FAQ</a>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 sm:gap-3">
            {!isLoggedIn ? (
              <>
                <button 
                  onClick={() => navigate('/login')}
                  className="text-xs sm:text-sm font-semibold text-neutral-700 hover:text-[#171717] px-2.5 py-1.5 transition-colors cursor-pointer"
                >
                  Login
                </button>
                <button 
                  onClick={handleCreatePageAction}
                  className="hidden sm:inline-flex bg-[#174F3B] hover:bg-[#103D2E] text-white px-4 py-2 rounded-full font-semibold text-xs transition-all shadow-xs active:scale-95 items-center gap-1.5 cursor-pointer"
                >
                  <span>Buat Halaman Gratis</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button 
                onClick={() => navigate('/barber/dashboard')}
                className="bg-[#285844] hover:bg-[#1E4334] text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg font-semibold text-xs transition-all shadow-xs active:scale-95 items-center gap-1.5 inline-flex cursor-pointer"
              >
                <span>Dashboard Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Mobile Toggle Button on the Right */}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              className={`md:hidden w-10 h-10 flex items-center justify-center rounded-xl active:scale-90 transition-transform duration-75 cursor-pointer ${
                mobileMenuOpen 
                  ? 'bg-neutral-200 text-black border border-neutral-300' 
                  : 'text-neutral-700 hover:text-black hover:bg-neutral-100'
              }`}
              aria-label={mobileMenuOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu floating overlay (does NOT push content down) */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="absolute top-full left-0 right-0 md:hidden border-t border-neutral-200/90 bg-[#F7F6F2] px-5 py-5 space-y-4 shadow-2xl max-h-[calc(100vh-4rem)] overflow-y-auto transform-gpu will-change-transform z-50"
            >
              <div className="flex flex-col gap-1 text-sm font-semibold text-neutral-800">
                <a 
                  href="#fitur" 
                  onClick={(e) => handleNavClick(e, 'fitur')} 
                  className="py-2.5 px-3 rounded-lg hover:bg-neutral-200/60 active:scale-98 transition-all flex items-center justify-between"
                >
                  <span>Fitur</span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                </a>
                <a 
                  href="#cara-kerja" 
                  onClick={(e) => handleNavClick(e, 'cara-kerja')} 
                  className="py-2.5 px-3 rounded-lg hover:bg-neutral-200/60 active:scale-98 transition-all flex items-center justify-between"
                >
                  <span>Cara Kerja</span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                </a>
                <a 
                  href="#untuk-barber" 
                  onClick={(e) => handleNavClick(e, 'untuk-barber')} 
                  className="py-2.5 px-3 rounded-lg hover:bg-neutral-200/60 active:scale-98 transition-all flex items-center justify-between"
                >
                  <span>Capster & Barber</span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                </a>
                <a 
                  href="#harga" 
                  onClick={(e) => handleNavClick(e, 'harga')} 
                  className="py-2.5 px-3 rounded-lg hover:bg-neutral-200/60 active:scale-98 transition-all flex items-center justify-between"
                >
                  <span>Harga</span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                </a>
                <a 
                  href="#faq" 
                  onClick={(e) => handleNavClick(e, 'faq')} 
                  className="py-2.5 px-3 rounded-lg hover:bg-neutral-200/60 active:scale-98 transition-all flex items-center justify-between"
                >
                  <span>FAQ</span>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-400" />
                </a>
              </div>

              <div className="pt-3 border-t border-neutral-200/80 flex flex-col gap-2">
                {!isLoggedIn ? (
                  <>
                    <button 
                      onClick={() => { setMobileMenuOpen(false); navigate('/login'); }}
                      className="w-full py-2.5 text-center font-semibold text-sm text-neutral-800 bg-white border border-neutral-300 rounded-xl shadow-2xs hover:bg-neutral-50 active:scale-98 transition-all"
                    >
                      Login ke Akun
                    </button>
                    <button 
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleCreatePageAction();
                      }}
                      className="w-full py-2.5 text-center font-semibold text-sm bg-[#171717] hover:bg-black text-white rounded-xl shadow-xs active:scale-98 transition-all"
                    >
                      Buat Halaman Gratis
                    </button>
                  </>
                ) : (
                  <button 
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate('/barber/dashboard');
                    }}
                    className="w-full py-2.5 text-center font-semibold text-sm bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl shadow-xs active:scale-98 transition-all"
                  >
                    Buka Dashboard Studio
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.nav>

      {/* Lightweight GPU backdrop overlay */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden fixed inset-0 bg-black/40 z-40 transform-gpu"
          />
        )}
      </AnimatePresence>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 2. HERO SECTION ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="relative overflow-hidden pt-6 sm:pt-10 lg:pt-6 pb-14 sm:pb-20 px-4 sm:px-6">
        {/* Subtle Editorial Sage Organic Accents */}
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full bg-[#D9E5DC]/55 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute top-24 -left-32 w-[320px] h-[320px] rounded-full bg-[#285844]/10 blur-3xl" />

        <div className="relative max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          
          {/* Left Hero Column: Copy & Claim Bar */}
          <div className="lg:col-span-7 text-center lg:text-left flex flex-col items-center lg:items-start">

            <h1 className="text-[1.75rem] sm:text-5xl lg:text-[3.25rem] font-display font-extrabold text-[#171717] tracking-tight leading-[1.14] mb-4">
              Barber & Capster Punya Identitas. <br />
              <span className="text-[#285844]">Pelanggan Lebih Mudah</span> Menemukanmu.
            </h1>

            <p className="text-base sm:text-lg text-neutral-600 font-normal leading-relaxed max-w-xl mb-6">
              Satu link untuk menampilkan profil, portfolio haircut, daftar layanan & harga, serta sistem booking jadwal cukur langsung tanpa ribet chat manual.
            </p>

            {/* Interactive Username Claim Input */}
            <div id="claim-box" className="w-full max-w-md mb-4">
              <form 
                onSubmit={handleClaimSubmit}
                className="p-1.5 bg-white rounded-2xl border border-neutral-200/90 shadow-[0_12px_30px_rgba(23,23,23,0.06)] focus-within:border-[#285844] focus-within:ring-2 focus-within:ring-[#285844]/15 transition-all flex flex-col sm:flex-row items-center gap-2"
              >
                <div className="flex items-center px-3.5 py-2 w-full text-left">
                  <span className="text-neutral-400 font-mono text-xs font-semibold select-none">
                    {appDomain}/
                  </span>
                  <input 
                    type="text"
                    value={usernameInput}
                    onChange={handleUsernameChange}
                    placeholder="namamu"
                    className="bg-transparent text-[#171717] placeholder-neutral-400 font-mono font-medium text-xs sm:text-sm outline-none w-full ml-0.5"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#1B4332] hover:bg-[#143326] text-white font-semibold text-xs rounded-xl shrink-0 transition-all cursor-pointer active:scale-98 shadow-xs"
                >
                  {usernameSuccess ? 'Menuju Link...' : 'Klaim Link'}
                </button>
              </form>

              {/* Feedback validation message */}
              {usernameError && (
                <p className="text-xs text-red-600 font-medium mt-2 text-left pl-2">
                  {usernameError}
                </p>
              )}
              {usernameSuccess && (
                <p className="text-xs text-emerald-700 font-medium mt-2 text-left pl-2 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> Username valid! Mengalihkan ke halaman pendaftaran...
                </p>
              )}
            </div>

          </div>

          {/* Right Hero Column: Authentic Mobile Phone Mockup */}
          <div className="lg:col-span-5 flex justify-center relative">
            <div aria-hidden="true" className="pointer-events-none absolute -inset-4 rounded-[56px] bg-[#DCE9DC]/65 blur-2xl -z-10" />
            {/* Classic Barber Pole Accent (matches reference editorial hero) */}
            <div aria-hidden="true" className="pointer-events-none hidden sm:block absolute -right-2 md:right-4 lg:-right-6 bottom-6 z-0 rotate-[14deg]">
              <BarberPole idPrefix="hero-bp" className="w-24 md:w-28 h-auto" />
            </div>
            <div className="ecukur-float-slow w-full max-w-[300px] sm:max-w-[330px] bg-[#171717] rounded-[44px] p-3 shadow-[0_28px_65px_rgba(16,61,46,0.22)] border-4 border-neutral-800 text-white relative z-10">
              
              {/* Phone Camera Notch */}
              <div className="w-24 h-4 bg-neutral-900 rounded-full mx-auto mb-3" />

              {/* Inner Mobile Screen */}
              <div className="bg-[#1C1C1C] rounded-[32px] p-4 text-center border border-neutral-800 space-y-3.5">
                
                {/* Profile Avatar */}
                <div className="relative w-16 h-16 mx-auto">
                  <img 
                    src={activeData.photo} 
                    alt={activeData.name} 
                    decoding="async"
                    className="w-full h-full rounded-full object-cover border-2 border-neutral-700" 
                  />
                  <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[#1C1C1C]" />
                </div>

                <div>
                  <h4 className="font-display font-bold text-sm text-white flex items-center justify-center gap-1">
                    {activeData.name}
                    <span className="text-[10px] bg-white text-black rounded-full px-1 font-bold">✓</span>
                  </h4>
                  <p className="font-mono text-[10px] text-neutral-400">{activeData.handle}</p>
                  <p className="text-[11px] text-neutral-300 font-light mt-1.5 leading-snug">
                    {activeData.bio}
                  </p>
                </div>

                {/* Status Pill */}
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-800/80 text-[10px] text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>{activeData.schedule || 'Buka 10:00 - 21:00'}</span>
                </div>

                {/* Primary Direct Booking Button */}
                <div 
                  className="w-full py-2.5 bg-[#285844] hover:bg-[#1E4334] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Pilih Jam & Booking Langsung</span>
                </div>

                {/* Services Micro-list */}
                <div className="space-y-1.5 text-left pt-1">
                  <span className="text-[10px] uppercase font-mono tracking-wider text-neutral-400 font-semibold block">
                    Layanan & Tarif:
                  </span>
                  {activeData.services.slice(0, 2).map((srv, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-[#242424] border border-neutral-800 flex justify-between items-center text-xs">
                      <span className="text-neutral-200 text-[11px] font-medium truncate">{srv.name}</span>
                      <span className="font-mono text-emerald-400 text-[11px] font-semibold">{srv.price}</span>
                    </div>
                  ))}
                </div>

                {/* Micro Portfolio */}
                <div className="text-left pt-1">
                  <span className="text-[10px] uppercase font-mono tracking-wider text-neutral-400 font-semibold block mb-1">
                    Hasil Cukur:
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {activeData.haircuts.map((h, i) => (
                      <img key={i} src={h.img} alt={h.name} loading="lazy" decoding="async" className="w-full h-16 rounded-lg object-cover" />
                    ))}
                  </div>
                </div>

                {/* Footer Micro */}
                <div className="pt-2 border-t border-neutral-800 text-[9px] font-mono text-neutral-500">
                  {appDomain}/{activeData.id} &bull; Profil Resmi
                </div>

              </div>

            </div>
          </div>

        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 3. TRUST / COMMUNITY STRIP ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="untuk-barber" className="scroll-mt-20 py-6 sm:py-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto bg-white rounded-[28px] border border-neutral-200/70 shadow-[0_14px_40px_rgba(23,23,23,0.05)] p-4 sm:p-8">
          <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 font-semibold text-center mb-5 sm:mb-6">
            Dirancang Untuk Berbagai Segmen Industri Pangkas Rambut
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-7">
            {[
              {
                title: 'Barbershop Modern',
                desc: 'Studio grooming premium dengan banyak kapabilitas dan tim capster profesional.',
                icon: Store
              },
              {
                title: 'Capster Mandiri',
                desc: 'Artis cukur yang ingin membangun nama panggung dan portofolio pribadi.',
                icon: User
              },
              {
                title: 'Pangkas Tradisional (ASGAR)',
                desc: 'Usaha cukur legendaris yang ingin tampil rapi di era media sosial.',
                icon: Scissors
              },
              {
                title: 'Barber Panggilan / Freelance',
                desc: 'Spesialis home service yang butuh link praktis untuk kirim daftar harga.',
                icon: MapPin
              }
            ].map((seg, i) => {
              const Icon = seg.icon;
              return (
                <div key={i} className="flex flex-col items-center text-center p-3 rounded-2xl transition-colors hover:bg-[#F7F6F2]/70">
                  <div className="w-11 h-11 rounded-full bg-[#D9E5DC]/80 text-[#285844] flex items-center justify-center mb-3">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-bold text-sm text-[#171717] mb-1">
                    {seg.title}
                  </h3>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    {seg.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 4. PROBLEM & SOLUTION SECTION ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="py-16 sm:py-24 max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-xs font-mono uppercase tracking-widest text-[#285844] font-semibold">
            Masalah vs Solusi
          </span>
          <h2 className="text-2xl sm:text-4xl font-display font-extrabold text-[#171717] tracking-tight mt-2 mb-4">
            Mengapa Barber Butuh Satu Link Khusus?
          </h2>
          <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">
            Menjawab kesulitan komunikasi antara pelanggan dan barber tanpa perlu membuat website rumit yang mahal.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
          
          {/* Sisi Masalah */}
          <div className="p-6 sm:p-8 rounded-[28px] bg-white border border-neutral-200/80 shadow-[0_10px_30px_rgba(23,23,23,0.04)] flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-200 text-neutral-700 text-xs font-semibold mb-4">
                <span>❌ Cara Lama yang Merepotkan</span>
              </div>
              <h3 className="text-xl font-display font-bold text-[#171717] mb-4">
                Informasi Tersebar & Pelanggan Ragu Datang
              </h3>
              <ul className="space-y-3.5 text-sm text-neutral-700">
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold shrink-0">•</span>
                  <span>Daftar harga hanya ada di sorotan story IG lama yang sulit dicari.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold shrink-0">•</span>
                  <span>Pelanggan harus bolak-balik chat WhatsApp hanya untuk menanyakan ongkos cukur.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold shrink-0">•</span>
                  <span>Foto hasil potongan tercampur dengan postingan harian di feed media sosial.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-red-500 font-bold shrink-0">•</span>
                  <span>Alamat lokasi studio tidak memiliki link peta langsung.</span>
                </li>
              </ul>
            </div>
            <p className="text-xs text-neutral-500 mt-6 pt-4 border-t border-neutral-200">
              Menghabiskan waktu barber yang seharusnya fokus melayani pelanggan mencukur.
            </p>
          </div>

          {/* Sisi Solusi */}
          <div className="p-6 sm:p-8 rounded-[28px] bg-white border border-[#285844]/35 shadow-[0_14px_38px_rgba(40,88,68,0.08)] flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D9E5DC] text-[#285844] text-xs font-semibold mb-4">
                <span>✓ Solusi Rapi dengan E Cukur</span>
              </div>
              <h3 className="text-xl font-display font-bold text-[#171717] mb-4">
                Semua Kebutuhan dalam Satu Tautan Siap Bagikan
              </h3>
              <ul className="space-y-3.5 text-sm text-neutral-700">
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Satu alamat link rapi: <strong className="text-[#171717]">{appDomain}/namamu</strong> yang mudah diingat.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Menu layanan transparan lengkap dengan estimasi durasi potong.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Galeri foto gaya rambut asli karya barber (bukan foto stok internet).</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Sistem booking mandiri di web (pilih tanggal, jam slot, dan layanan instan).</span>
                </li>
              </ul>
            </div>
            <div className="mt-6 pt-4 border-t border-neutral-200">
              <span className="text-xs font-semibold text-[#285844]">
                Tingkatkan kepercayaan pelanggan baru sejak pandangan pertama.
              </span>
            </div>
          </div>

        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 5. FEATURE SHOWCASE (9 MODUL UTAMA) ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="fitur" className="relative scroll-mt-20 py-16 sm:py-24">
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
          
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="text-xs font-mono uppercase tracking-widest text-[#285844] font-semibold">
              Fitur Lengkap
            </span>
            <h2 className="text-2xl sm:text-4xl font-display font-extrabold text-[#171717] tracking-tight mt-2 mb-4">
              Dibangun Khusus Untuk Kebutuhan Barber
            </h2>
            <p className="text-sm sm:text-base text-neutral-600">
              Modul-modul praktis yang langsung siap pakai tanpa perlu keahlian teknis atau coding.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            
            {/* Fitur A: Profil Barber */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <User className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Profil Barber</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Tampilkan foto profil profesional, nama panggung, biografi singkat, dan tautan akun Instagram atau TikTok.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">{appDomain}/namamu &bull; Siap Pakai</span>
            </div>

            {/* Fitur B: Portfolio Haircut */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <Sparkles className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Portfolio Haircut</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Galeri foto khusus model potongan rambut (Taper, Mullet, Fade, Perm) agar klien bisa memilih referensi gaya.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Katalog Foto Resolusi Tinggi</span>
            </div>

            {/* Fitur C: Menu Layanan & Harga */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <Scissors className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Menu Layanan & Harga</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Daftar layanan dengan transparansi harga dan estimasi waktu, menghindari kesalahpahaman ongkos cukur.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Tarif Jelas & Durasi Potong</span>
            </div>

            {/* Fitur D: Booking Otomatis Langsung di Web */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <Calendar className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Booking Jadwal Langsung di Web</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Pelanggan memilih tanggal, jam slot kosong, dan layanan langsung di browser tanpa perlu chat bolak-balik. Pesanan masuk otomatis ke dashboard barber.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Kalender Slot Otomatis</span>
            </div>

            {/* Fitur E: Lokasi, Peta & Home Service */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <MapPin className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Peta Lokasi & Home Service</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Pin lokasi studio dengan navigasi Google Maps, plus mode layanan panggilan ke rumah dengan hitung jarak & ongkos transport otomatis.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Pin Peta & Ongkos Jarak Otomatis</span>
            </div>

            {/* Fitur F: Statistik & Kustomisasi */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <BarChart2 className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Statistik & Kustomisasi Tema</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Pantau ringkasan omset, performa capster, dan ubah tema warna halaman link bio sesuai karakter tokomu langsung dari dashboard.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Analitik Omset & Tema Eksklusif</span>
            </div>

            {/* Fitur G: Pembayaran QRIS & Tiket Digital */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <Ticket className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Pembayaran QRIS & Booking Pass</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Terima pembayaran QRIS dengan unggah bukti transfer, pelepasan slot otomatis jika belum dibayar, dan tiket pass siap unduh (PNG/JPG).
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Verifikasi QRIS & E-Ticket</span>
            </div>

            {/* Fitur H: Kasir Walk-in POS & Tim Capster */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <Users className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">Kasir Walk-in POS & Tim Capster</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Catat pelanggan yang datang langsung di studio lengkap dengan pilihan capster, sinkronisasi jadwal 2-arah, dan rekap komisi tim.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Sinkronisasi Kasir & Online</span>
            </div>

            {/* Fitur I: Plakat QR Code Siap Cetak */}
            <div className="rounded-[24px] border border-neutral-200/70 bg-white/95 p-6 flex flex-col justify-between shadow-[0_8px_24px_rgba(23,23,23,0.04)] transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#285844]/35 hover:shadow-[0_14px_34px_rgba(40,88,68,0.10)]">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#D9E5DC] text-[#285844] flex items-center justify-center mb-4">
                  <QrCode className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg text-[#171717] mb-2">QR Code Meja Kasir</h3>
                <p className="text-sm text-neutral-600 leading-relaxed mb-4">
                  Unduh plakat QR Code profil barbershop dalam format PNG, JPG, atau PDF untuk ditempel di meja kasir dan cermin cukur.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-400">Siap Cetak Resolusi Tinggi</span>
            </div>

          </div>

        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 6. LIVE PRODUCT PREVIEW SECTION ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="preview" className="scroll-mt-20 py-16 sm:py-24 max-w-6xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-mono uppercase tracking-widest text-[#285844] font-semibold">
            Pratinjau Interaktif
          </span>
          <h2 className="text-2xl sm:text-4xl font-display font-extrabold text-[#171717] tracking-tight mt-2 mb-3">
            Lihat Bagaimana Tampilan Profilmu
          </h2>
          <p className="text-sm sm:text-base text-neutral-600">
            Pilih segmen barber di bawah untuk melihat contoh nyata halaman publik di layar smartphone pelanggan.
          </p>

          {/* Persona Switcher Tabs */}
          <div className="flex flex-wrap justify-center items-center gap-1.5 p-1 bg-white rounded-2xl sm:rounded-full border border-neutral-200 mt-6 shadow-sm max-w-full">
            {[
              { id: 'reza', label: 'Capster Mandiri' },
              { id: 'studio', label: 'Barbershop Modern' },
              { id: 'asgar', label: 'Pangkas Tradisional' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewPersona(tab.id)}
                className={`px-3 sm:px-4 py-2 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  previewPersona === tab.id 
                    ? 'bg-[#285844] text-white shadow-sm' 
                    : 'text-neutral-600 hover:text-black'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Phone Screen Container */}
        <div className="relative max-w-md mx-auto">
          <div aria-hidden="true" className="pointer-events-none hidden sm:block absolute -inset-x-10 -inset-y-6 rounded-full bg-[#D9E5DC]/55 blur-3xl -z-10" />
          <div className="bg-white rounded-[32px] p-6 sm:p-8 border border-neutral-200/80 shadow-[0_20px_55px_rgba(23,23,23,0.08)]">
          
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-neutral-100">
            <span className="text-xs font-mono text-neutral-500">
              Pratinjau Tampilan Link Bio
            </span>
            <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-neutral-100 text-neutral-600 font-semibold">
              Interaktif
            </span>
          </div>

          <div className="text-center flex flex-col items-center">
            <img 
              src={activeData.photo} 
              alt={activeData.name} 
              loading="lazy"
              decoding="async"
              className="w-20 h-20 rounded-full object-cover border-2 border-neutral-200 shadow-sm mb-3" 
            />
            <h3 className="font-display font-bold text-lg text-[#171717]">{activeData.name}</h3>
            <span className="font-mono text-xs text-neutral-500 mb-2">{activeData.handle}</span>
            <p className="text-xs text-neutral-600 leading-relaxed max-w-xs mb-3">{activeData.bio}</p>
            
            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#D9E5DC] text-[#285844] text-[11px] font-semibold mb-5">
              <span>{activeData.chair}</span>
            </div>

            {/* Action Button */}
            <div 
              className="w-full py-3 bg-[#285844] text-white rounded-xl font-semibold text-xs flex items-center justify-center gap-2 mb-4 shadow-sm"
            >
              <Calendar className="w-4 h-4" />
              <span>Pilih Jam & Booking Jadwal</span>
            </div>

            {/* Service list */}
            <div className="w-full text-left space-y-2 mb-4">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 font-bold block">
                Menu Layanan:
              </span>
              {activeData.services.map((srv, i) => (
                <div key={i} className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-semibold text-neutral-800">{srv.name}</div>
                    <div className="text-[10px] text-neutral-500">{srv.time}</div>
                  </div>
                  <span className="font-mono font-bold text-[#285844]">{srv.price}</span>
                </div>
              ))}
            </div>

            {/* Haircuts */}
            <div className="w-full text-left">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 font-bold block mb-2">
                Portfolio Hasil Potong:
              </span>
              <div className="grid grid-cols-2 gap-2">
                {activeData.haircuts.map((h, i) => (
                  <div key={i} className="rounded-xl overflow-hidden border border-neutral-200">
                    <img src={h.img} alt={h.name} loading="lazy" decoding="async" className="w-full h-24 object-cover" />
                    <div className="p-1.5 text-center text-[10px] font-medium text-neutral-700 bg-neutral-50">
                      {h.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>
        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 7. HOW IT WORKS ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="cara-kerja" className="scroll-mt-20 py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="text-xs font-mono uppercase tracking-widest text-[#285844] font-semibold">
              Alur Penggunaan
            </span>
            <h2 className="text-2xl sm:text-4xl font-display font-extrabold text-[#171717] tracking-tight mt-2 mb-4">
              Mulai dalam 3 Langkah Mudah
            </h2>
            <p className="text-sm sm:text-base text-neutral-600">
              Tidak butuh waktu berjam-jam. Profil siap dibagikan dalam hitungan menit.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            {[
              {
                step: '01',
                title: 'Klaim Username Pilihanmu',
                desc: `Daftar gratis dan tentukan alamat unikmu seperti ${appDomain}/namamu atau ${appDomain}/barbershop.`
              },
              {
                step: '02',
                title: 'Atur Profil & Layanan',
                desc: 'Upload foto terbaik, tentukan tarif layanan, dan atur jam operasional untuk mulai menerima booking jadwal langsung dari pelanggan.'
              },
              {
                step: '03',
                title: 'Bagikan Link ke Media Sosial',
                desc: 'Pasang tautan di bio Instagram, TikTok, WhatsApp bisnis, atau cetak kode QR di meja kasir studio tokomu.'
              }
            ].map((st, i) => (
              <div key={i} className="relative p-6 rounded-[24px] bg-white border border-neutral-200/80 shadow-[0_8px_24px_rgba(23,23,23,0.04)] flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#D9E5DC]/80 text-base font-display font-black text-[#285844] mb-4">
                    {st.step}
                  </span>
                  <h3 className="font-display font-bold text-lg text-[#171717] mb-2">
                    {st.title}
                  </h3>
                  <p className="text-sm text-neutral-600 leading-relaxed">
                    {st.desc}
                  </p>
                </div>
                {i < 2 && (
                  <span aria-hidden="true" className="hidden md:flex absolute -right-5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[#F7F6F2] border border-neutral-200 items-center justify-center text-[#285844] text-sm font-bold shadow-xs">
                    →
                  </span>
                )}
              </div>
            ))}
          </div>

        </div>
      </section>



      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 9. PRICING (HONEST & TRANSPARENT) ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="harga" className="scroll-mt-20 py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-mono uppercase tracking-widest text-[#285844] font-semibold">
              Pilihan Paket & Bundling
            </span>
            <h2 className="text-2xl sm:text-4xl font-display font-extrabold text-[#171717] tracking-tight mt-2 mb-3">
              Pilih Paket Sesuai Kebutuhan Bisnismu
            </h2>
            <p className="text-sm text-neutral-600">
              Mulai gratis dengan fitur esensial, atau pilih paket hemat berlangganan langsung 3 bulan, 6 bulan, hingga 1 tahun.
            </p>

            {/* DURATION SWITCHER WITH ANIMATION */}
            <div className="mt-8 flex justify-center">
              <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto max-w-sm sm:max-w-none p-1.5 bg-[#F8F7F0] rounded-2xl border border-neutral-200 gap-1.5 sm:gap-2 shadow-xs">
                {[
                  { months: 1, label: '1 Bulan', tag: null },
                  { months: 3, label: '3 Bulan', tag: 'Hemat s.d 15rb' },
                  { months: 6, label: '6 Bulan', tag: 'Hemat s.d 59rb' },
                  { months: 12, label: '1 Tahun', tag: 'Hemat s.d 179rb', hot: true }
                ].map((dur) => {
                  const isSelected = billingDuration === dur.months;
                  return (
                    <button
                      key={dur.months}
                      type="button"
                      onClick={() => setBillingDuration(dur.months)}
                      className={`relative px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                        isSelected
                          ? 'bg-[#174F3B] text-white shadow-sm'
                          : 'text-neutral-700 hover:text-neutral-900 hover:bg-neutral-200/50'
                      }`}
                    >
                      <span>{dur.label}</span>
                      {dur.tag && (
                        <span
                          className={`text-[9px] sm:text-[10px] px-1.5 py-0.5 rounded-full font-extrabold tracking-tight ${
                            isSelected
                              ? 'bg-amber-400 text-neutral-950'
                              : dur.hot
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-neutral-200 text-neutral-700'
                          }`}
                        >
                          {dur.tag}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch">
            
            {/* 1. PLAN FREE */}
            <div className="p-6 sm:p-7 rounded-3xl bg-white border border-neutral-300 shadow-xs flex flex-col justify-between hover:border-neutral-400 transition-all">
              <div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-100 text-neutral-700 text-xs font-semibold mb-4">
                  <span>Gratis Selamanya</span>
                </div>
                <h3 className="font-display font-bold text-2xl text-[#171717] mb-1">Paket Free</h3>
                <p className="text-xs text-neutral-600 mb-6">Cocok untuk barber pemula yang baru memulai digitalisasi profil.</p>
                
                <div className="flex items-baseline gap-1 mb-6">
                  <span className="text-4xl font-display font-extrabold text-[#171717]">Rp 0</span>
                  <span className="text-xs font-mono text-neutral-500">/ selamanya</span>
                </div>

                <ul className="space-y-3 text-sm text-neutral-700 mb-8">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Halaman profil publik <strong className="text-neutral-900">{appDomain}/namamu</strong></span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Maksimal <strong>5 menu layanan</strong> cukur</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Maksimal <strong>10 foto portofolio</strong> haircut</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Sistem booking jadwal otomatis langsung di web</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Pembayaran reservasi 100% Cashless QRIS</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Fitur sawer tip kopi digital standar</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>Penarikan saldo omset ke rekening bank</span>
                  </li>
                </ul>
              </div>

              <button
                onClick={() => {
                  setSelectedPlan('free');
                  const el = document.getElementById('claim-box');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                    const input = el.querySelector('input');
                    if (input) input.focus();
                  }
                }}
                className="w-full py-3.5 bg-neutral-900 hover:bg-neutral-800 text-white font-semibold text-sm rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                Mulai Gratis Sekarang
              </button>
            </div>

            {/* 2. PLAN CAPSTER (POPULAR HIGHLIGHT) */}
            {(() => {
              const capBundle = PRICING_BUNDLES.capster[billingDuration] || PRICING_BUNDLES.capster[1];
              const originalAmount = 49000 * billingDuration;
              return (
                <div className="p-6 sm:p-7 rounded-3xl bg-[#F7F6F2] border-2 border-[#285844] shadow-md flex flex-col justify-between relative">
                  {/* Floating Single Pill Badge */}
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span className="px-3.5 py-1 rounded-full bg-[#1E4334] text-white text-[11px] font-bold tracking-wide shadow-sm flex items-center gap-1.5 whitespace-nowrap border border-[#285844]">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>Paling Populer</span>
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-4 mt-1">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D9E5DC] text-[#285844] text-xs font-bold">
                        <span>Capster Mandiri & Home Service</span>
                      </div>
                      {capBundle?.discountLabel && (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold tracking-tight whitespace-nowrap">
                          {capBundle.discountLabel}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-bold text-2xl text-[#171717] mb-1">Paket Capster</h3>
                    <p className="text-xs text-neutral-600 mb-5">Untuk capster profesional, stylist mandiri & barber panggilan.</p>
                    
                    <div className="mb-6">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`cap-${billingDuration}`}
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.2 }}
                        >
                          {Number(capBundle?.discount || 0) > 0 && (
                            <div className="text-xs text-neutral-400 line-through mb-0.5">
                              Rp {Number(originalAmount || 0).toLocaleString('id-ID')}
                            </div>
                          )}
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="text-2xl sm:text-3xl font-display font-extrabold text-[#171717] tracking-tight whitespace-nowrap">
                              Rp {Number(capBundle?.total || 0).toLocaleString('id-ID')}
                            </span>
                            <span className="text-xs font-mono text-neutral-500 whitespace-nowrap">
                              / {billingDuration === 1 ? 'bulan' : `${billingDuration} bulan`}
                            </span>
                          </div>
                          {billingDuration > 1 && (
                            <div className="text-[11.5px] text-emerald-800 font-semibold mt-1">
                              Setara Rp {Math.round(Number(capBundle?.total || 0) / billingDuration).toLocaleString('id-ID')}/bln
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <ul className="space-y-3 text-sm text-neutral-700 mb-8">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span><strong>Semua fitur dalam Paket Free</strong></span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Menu layanan cukur <strong>tanpa batas (Unlimited)</strong></span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Portofolio foto haircut <strong>tanpa batas (Unlimited)</strong></span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Mode Home Service & radius area panggilan</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Badge Capster Terverifikasi (Centang Emas Pro)</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Kustomisasi tema warna bio link eksklusif</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Preset sawer tip kopi bebas & fleksibel</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Statistik tayangan profil & klik tautan</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedPlan('capster');
                      const el = document.getElementById('claim-box');
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth' });
                        const input = el.querySelector('input');
                        if (input) input.focus();
                      }
                    }}
                    className="w-full py-3.5 bg-[#285844] hover:bg-[#1E4334] text-white font-semibold text-sm rounded-xl transition-all shadow-sm cursor-pointer active:scale-98"
                  >
                    Pilih Paket Capster {billingDuration > 1 ? `(${billingDuration} Bln)` : ''}
                  </button>
                </div>
              );
            })()}

            {/* 3. PLAN BARBER (STUDIO & BUSINESS) */}
            {(() => {
              const barBundle = PRICING_BUNDLES.barber[billingDuration] || PRICING_BUNDLES.barber[1];
              const originalAmount = 99000 * billingDuration;
              return (
                <div className="p-6 sm:p-7 rounded-3xl bg-white border border-neutral-300 shadow-xs flex flex-col justify-between hover:border-neutral-400 transition-all relative">
                  <div>
                    <div className="flex items-center justify-between mb-4 mt-1">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold">
                        <Crown className="w-3.5 h-3.5 text-amber-600" />
                        <span>Studio & Barbershop</span>
                      </div>
                      {barBundle?.discountLabel && (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-bold tracking-tight whitespace-nowrap">
                          {barBundle.discountLabel}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-bold text-2xl text-[#171717] mb-1">Paket Barber</h3>
                    <p className="text-xs text-neutral-600 mb-5">Untuk pemilik barbershop fisik dengan kursi & tim capster.</p>
                    
                    <div className="mb-6">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`bar-${billingDuration}`}
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.2 }}
                        >
                          {Number(barBundle?.discount || 0) > 0 && (
                            <div className="text-xs text-neutral-400 line-through mb-0.5">
                              Rp {Number(originalAmount || 0).toLocaleString('id-ID')}
                            </div>
                          )}
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="text-2xl sm:text-3xl font-display font-extrabold text-[#171717] tracking-tight whitespace-nowrap">
                              Rp {Number(barBundle?.total || 0).toLocaleString('id-ID')}
                            </span>
                            <span className="text-xs font-mono text-neutral-500 whitespace-nowrap">
                              / {billingDuration === 1 ? 'bulan' : `${billingDuration} bulan`}
                            </span>
                          </div>
                          {billingDuration > 1 && (
                            <div className="text-[11.5px] text-amber-800 font-semibold mt-1">
                              Setara Rp {Math.round(Number(barBundle?.total || 0) / billingDuration).toLocaleString('id-ID')}/bln
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <ul className="space-y-3 text-sm text-neutral-700 mb-8">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span><strong>Semua fitur dalam Paket Capster</strong></span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Manajemen multi-capster & tim barbershop</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Pelanggan bebas pilih capster saat booking</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Rekap finansial & bagi hasil komisi otomatis</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Pengaturan jadwal kerja & shift operasional</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Kit cetak standee QR Code akrilik meja siap print</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Ekspor laporan keuangan (Excel / CSV)</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>Lencana Resmi Official Studio & Prioritas Bisnis</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedPlan('barber');
                      const el = document.getElementById('claim-box');
                      if (el) {
                        el.scrollIntoView({ behavior: 'smooth' });
                        const input = el.querySelector('input');
                        if (input) input.focus();
                      }
                    }}
                    className="w-full py-3.5 border-2 border-[#285844] text-[#285844] hover:bg-[#285844] hover:text-white font-semibold text-sm rounded-xl transition-all cursor-pointer active:scale-98"
                  >
                    Pilih Paket Barber {billingDuration > 1 ? `(${billingDuration} Bln)` : ''}
                  </button>
                </div>
              );
            })()}

          </div>

          <p className="text-center text-xs text-neutral-500 mt-8">
            *Tidak ada komitmen kartu kredit atau biaya tersembunyi. Dapat berganti paket kapan saja.
          </p>

        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 10. FAQ SECTION ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="faq" className="scroll-mt-20 py-16 sm:py-24 max-w-4xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-xl mx-auto mb-12">
          <span className="text-xs font-mono uppercase tracking-widest text-[#285844] font-semibold">
            Pertanyaan Umum
          </span>
          <h2 className="text-2xl sm:text-4xl font-display font-extrabold text-[#171717] tracking-tight mt-2 mb-3">
            Sering Ditanyakan
          </h2>
          <p className="text-sm text-neutral-600">
            Hal-hal mendasar seputar pendaftaran, pengelolaan profil, dan cara pemakaian E Cukur.
          </p>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, index) => {
            const isOpen = openFaqIndex === index;
            return (
              <div 
                key={index} 
                className="rounded-2xl border border-neutral-200/80 bg-white shadow-[0_6px_18px_rgba(23,23,23,0.03)] hover:border-[#285844]/30 overflow-hidden transition-all"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? -1 : index)}
                  className="w-full p-4 sm:p-5 text-left flex justify-between items-center gap-4 focus:outline-none"
                >
                  <span className="font-display font-bold text-sm sm:text-base text-[#171717]">
                    {item.q}
                  </span>
                  <ChevronDown className={`w-4 h-4 text-neutral-500 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="px-4 sm:px-5 pb-5 text-sm text-neutral-600 leading-relaxed border-t border-neutral-100 pt-3"
                    >
                      {item.a}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 11. FINAL CALL TO ACTION ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="py-16 sm:py-24 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto bg-gradient-to-br from-[#174F3B] via-[#134634] to-[#103D2E] text-white rounded-[32px] p-8 sm:p-14 text-center relative overflow-hidden shadow-[0_24px_60px_rgba(16,61,46,0.28)]">
          <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-20 w-72 h-72 rounded-full bg-emerald-400/15 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-20 w-72 h-72 rounded-full bg-[#D9E5DC]/10 blur-3xl" />
          {/* Classic Barber Pole Accent (matches reference CTA banner) */}
          <div aria-hidden="true" className="pointer-events-none hidden lg:block absolute right-6 xl:right-10 -bottom-6 z-0 rotate-[16deg] opacity-95">
            <BarberPole idPrefix="cta-bp" className="w-24 xl:w-28 h-auto" />
          </div>
          
          <div className="relative z-10 max-w-2xl mx-auto">
            <span className="text-xs font-mono uppercase tracking-widest text-[#D9E5DC] font-semibold">
              Mulai Hari Ini
            </span>
            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-display font-extrabold tracking-tight mt-2 mb-4 leading-tight">
              Mulai Bangun Identitas Barbershop Kamu.
            </h2>
            <p className="text-sm sm:text-base text-neutral-200 font-light leading-relaxed mb-8">
              Satukan portfolio, layanan, dan kontak dalam satu link yang siap dibagikan ke seluruh pelangganmu.
            </p>

            <form 
              onSubmit={handleClaimSubmit}
              className="p-1.5 sm:p-2 bg-white rounded-2xl shadow-lg max-w-md mx-auto flex flex-col sm:flex-row items-center gap-2"
            >
              <div className="flex items-center px-3 py-2 w-full text-left">
                <span className="text-neutral-400 font-mono text-sm font-semibold select-none">
                  {appDomain}/
                </span>
                <input 
                  type="text"
                  value={usernameInput}
                  onChange={handleUsernameChange}
                  placeholder="namamu"
                  className="bg-transparent text-[#171717] placeholder-neutral-400 font-medium text-sm sm:text-base outline-none w-full ml-0.5"
                />
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto px-6 py-3 bg-[#171717] hover:bg-black text-white font-semibold text-sm rounded-xl shrink-0 transition-transform active:scale-95"
              >
                Buat Halaman Gratis
              </button>
            </form>

            <div className="mt-5 flex justify-center">
              <a
                href="https://drive.google.com/file/d/1dPWr2JAgysyHugo50jTE4Cr6nTtmrn-N/view?usp=sharing"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Guide Book Mitra (PDF)</span>
              </a>
            </div>
          </div>

        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* ━━━ 12. FOOTER ━━━ */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <footer className="py-12 px-4 sm:px-6 bg-[#171717] text-white text-xs">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-neutral-800">
          
          <div className="md:col-span-6 space-y-3">
            <div className="flex items-center">
              <Logo variant="horizontal" theme="light" size="md" />
            </div>
            <p className="text-neutral-400 max-w-sm leading-relaxed text-xs">
              Platform link-in-bio dan identitas digital untuk barber, capster, pangkas rambut tradisional, dan barbershop di Indonesia.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2">
            <h4 className="font-mono uppercase font-bold text-[11px] text-neutral-400 tracking-wider">Navigasi</h4>
            <ul className="space-y-1.5 text-neutral-300">
              <li><a href="#fitur" className="hover:text-white transition-colors">Fitur Produk</a></li>
              <li><a href="#cara-kerja" className="hover:text-white transition-colors">Cara Kerja</a></li>
              <li><a href="#harga" className="hover:text-white transition-colors">Paket & Harga</a></li>
              <li><a href="#faq" className="hover:text-white transition-colors">Pertanyaan Umum (FAQ)</a></li>
              <li>
                <a
                  href="https://drive.google.com/file/d/1dPWr2JAgysyHugo50jTE4Cr6nTtmrn-N/view?usp=sharing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-300 hover:text-white transition-colors font-semibold"
                >
                  <Download className="w-3 h-3" />
                  <span>Guide Book Mitra (PDF)</span>
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2">
            <h4 className="font-mono uppercase font-bold text-[11px] text-neutral-400 tracking-wider">Akses Akun</h4>
            <ul className="space-y-1.5 text-neutral-300">
              <li><a href="/login" className="hover:text-white transition-colors">Masuk ke Akun Barber</a></li>
              <li><a href="/register" className="hover:text-white transition-colors">Daftar Akun Barber</a></li>
            </ul>
            <h4 className="font-mono uppercase font-bold text-[11px] text-neutral-400 tracking-wider pt-3">Legal</h4>
            <ul className="space-y-1.5 text-neutral-300">
              <li><a href="/privasi" className="hover:text-white transition-colors">Kebijakan Privasi</a></li>
              <li><a href="/syarat-ketentuan" className="hover:text-white transition-colors">Syarat &amp; Ketentuan</a></li>
            </ul>
          </div>

        </div>

        <div className="max-w-6xl mx-auto pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-neutral-500 font-mono text-[11px]">
          <div>
            &copy; {CURRENT_YEAR} E Cukur. Semua hak dilindungi.
          </div>

          <div>
            <span>Dibuat untuk Barber & Capster Indonesia</span>
          </div>
        </div>
      </footer>
      </div>

    </div>
  );
}
