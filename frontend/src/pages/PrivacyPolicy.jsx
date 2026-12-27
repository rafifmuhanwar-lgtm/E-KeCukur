import React, { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Mail, ExternalLink } from 'lucide-react';
import Logo from '../components/Logo';
import { getAppDomain } from '../lib/domain';

function getSupportInfo() {
  try {
    const raw = localStorage.getItem('ecukur_platform_settings');
    const parsed = raw ? JSON.parse(raw) : null;
    const email = String(parsed?.supportEmail || 'noreply.ecukurstudio@gmail.com').trim();
    const waRaw = String(parsed?.supportWhatsapp || '').replace(/[^0-9]/g, '');
    return {
      email,
      whatsappUrl: waRaw
        ? `https://wa.me/${waRaw}?text=${encodeURIComponent('Halo Tim E-CUKUR, saya ingin bertanya terkait Kebijakan Privasi & data akun saya.')}`
        : ''
    };
  } catch {
    return { email: 'noreply.ecukurstudio@gmail.com', whatsappUrl: '' };
  }
}

export default function PrivacyPolicy() {
  const appDomain = getAppDomain();
  const support = useMemo(() => getSupportInfo(), []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, []);

  const sections = [
    {
      id: 'pendahuluan',
      title: '1. Pendahuluan',
      body: (
        <>
          <p>
            Kebijakan Privasi ini menjelaskan bagaimana <strong>e cukur</strong> ({appDomain}) mengumpulkan, menggunakan, menyimpan, dan melindungi informasi pribadi Anda saat mengakses situs web, membuat akun mitra barbershop/capster, menggunakan halaman link-in-bio, maupun melakukan pemesanan jadwal cukur dan pembayaran QRIS.
          </p>
          <p>
            Dengan menggunakan layanan kami, Anda menyatakan telah membaca dan memahami kebijakan ini.
          </p>
        </>
      )
    },
    {
      id: 'data-dikumpulkan',
      title: '2. Data yang Kami Kumpulkan',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Data Akun &amp; Identitas (Mitra Barber / Capster):</strong> nama lengkap atau nama studio, alamat email, kata sandi (terenkripsi oleh sistem autentikasi Supabase), atau informasi profil dasar apabila Anda masuk menggunakan <strong>Google OAuth</strong> (nama, email, foto profil).
          </li>
          <li>
            <strong>Data Profil Publik Link-in-Bio:</strong> username/slug unik, foto profil, banner, bio singkat, daftar layanan &amp; tarif, jam operasional, portofolio hasil cukur, tautan media sosial, serta data tim capster (khusus paket Barber Studio).
          </li>
          <li>
            <strong>Data Pemesanan (Pelanggan):</strong> nama pemesan, catatan gaya rambut opsional, layanan, capster, tanggal, serta jam jadwal yang dipilih.
          </li>
          <li>
            <strong>Data Lokasi (Khusus Home Service &amp; Peta Studio):</strong> titik koordinat peta dan alamat yang Anda masukkan secara sukarela untuk menampilkan lokasi studio atau menghitung jarak serta ongkos transport cukur panggilan.
          </li>
          <li>
            <strong>Data Pembayaran &amp; Pencairan:</strong> nominal tagihan, kode unik 3 digit, ID referensi transaksi, status pembayaran, serta informasi rekening bank/e-wallet yang disimpan mitra untuk keperluan pencairan saldo (withdrawal).
          </li>
          <li>
            <strong>Data Teknis Dasar:</strong> jenis perangkat/browser, informasi sesi lokal (<code>localStorage</code> / <code>sessionStorage</code>), serta alamat IP untuk perlindungan keamanan, pembatasan percobaan login gagal (rate limiting), dan pencegahan penyalahgunaan.
          </li>
        </ul>
      )
    },
    {
      id: 'penggunaan-data',
      title: '3. Bagaimana Kami Menggunakan Data',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>Menampilkan halaman profil publik link-in-bio mitra secara akurat kepada pelanggan.</li>
          <li>Memproses, mengunci slot jadwal anti-bentrok, dan mengelola antrean reservasi serta transaksi Walk-In POS.</li>
          <li>Membuat kode QRIS dinamis, memverifikasi status pembayaran, mengelola saldo <strong>Settlement (H+1)</strong> dan penarikan dana mitra.</li>
          <li>Mengirimkan pemberitahuan operasional penting kepada tim admin internal (seperti verifikasi pembayaran, pengajuan penarikan, dan peringatan keamanan).</li>
          <li>Meningkatkan stabilitas, keamanan, dan kualitas layanan platform.</li>
        </ul>
      )
    },
    {
      id: 'pembayaran-bukti',
      title: '4. Keamanan Pembayaran &amp; Bukti Transfer',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>
            Pembayaran melalui platform diproses menggunakan <strong>QRIS dinamis</strong> dengan nominal tepat (termasuk 3 digit kode unik). Kami <strong>tidak</strong> menyimpan PIN, kata sandi mobile banking, atau nomor kartu debit/kredit Anda.
          </li>
          <li>
            Jika pelanggan mengalami kendala dan memilih mengunggah <strong>screenshot bukti transfer</strong> di halaman pembayaran, gambar dikompresi langsung di browser dan diteruskan secara langsung ke kanal verifikasi internal tim admin (Telegram) untuk pencocokan mutasi — <strong>tidak disimpan secara permanen di penyimpanan file publik (Supabase Storage)</strong>.
          </li>
          <li>
            Untuk fitur <strong>Tip langsung ke QRIS pribadi capster</strong> (opsional), dana masuk langsung ke rekening pribadi capster yang bersangkutan di luar pengelolaan dana platform e cukur.
          </li>
        </ul>
      )
    },
    {
      id: 'pesan-retensi',
      title: '5. Masa Simpan Data &amp; Pesan Otomatis',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Pesan / Chat:</strong> isi pesan dirancang untuk <strong>terhapus otomatis setelah 24 jam</strong> guna menjaga privasi kedua belah pihak.
          </li>
          <li>
            <strong>Booking Belum Dibayar / Dibatalkan:</strong> tidak ditampilkan di daftar reservasi aktif maupun laporan omset mitra; slot jadwal yang dibatalkan atau kedaluwarsa otomatis dibebaskan.
          </li>
          <li>
            <strong>Riwayat Transaksi &amp; Penarikan:</strong> disimpan selama diperlukan untuk keperluan rekonsiliasi keuangan, audit internal, dan kepatuhan administrasi.
          </li>
          <li>
            <strong>Data Sesi Lokal:</strong> preferensi seperti status penutupan pengumuman atau tiket aktif disimpan sementara di browser Anda dan dapat dihapus kapan saja melalui pengaturan browser.
          </li>
        </ul>
      )
    },
    {
      id: 'pihak-ketiga',
      title: '6. Berbagi Data dengan Pihak Ketiga',
      body: (
        <>
          <p>
            Kami <strong>tidak menjual</strong> atau menyewakan data pribadi Anda kepada pihak ketiga mana pun. Data hanya diproses melalui penyedia infrastruktur teknis yang diperlukan agar layanan berjalan:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li><strong>Supabase:</strong> penyimpanan database terkelola dan layanan autentikasi akun (termasuk Google OAuth).</li>
            <li><strong>Vercel:</strong> hosting aplikasi web dan fungsi server (API serverless).</li>
            <li><strong>Google Maps / layanan peta:</strong> penentuan titik lokasi dan navigasi alamat (saat Anda menggunakannya).</li>
            <li><strong>Telegram Bot API:</strong> notifikasi operasional dan verifikasi bukti pembayaran ke tim admin internal e cukur.</li>
            <li><strong>Penyedia QRIS / bank:</strong> pemrosesan transaksi pembayaran QRIS dan transfer pencairan saldo.</li>
          </ul>
        </>
      )
    },
    {
      id: 'hak-pengguna',
      title: '7. Hak Anda atas Data Pribadi',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>Mengakses &amp; Memperbarui:</strong> mitra dapat memperbarui profil, layanan, portofolio, dan rekening pencairan kapan saja melalui Dashboard Barber.</li>
          <li><strong>Menonaktifkan atau Menghapus Data:</strong> Anda dapat meminta penghapusan akun atau koreksi data pribadi dengan menghubungi tim dukungan resmi kami melalui email di bawah.</li>
          <li><strong>Mencabut Akses Google:</strong> jika Anda login via Google OAuth, Anda dapat mencabut izin aplikasi kapan saja melalui halaman Keamanan Akun Google Anda.</li>
        </ul>
      )
    },
    {
      id: 'perubahan-kontak',
      title: '8. Perubahan Kebijakan &amp; Kontak',
      body: (
        <>
          <p>
            Kami dapat memperbarui Kebijakan Privasi ini sewaktu-waktu untuk menyesuaikan fitur baru maupun ketentuan hukum yang berlaku di Indonesia. Perubahan akan berlaku sejak tanggal pembaruan yang tercantum di halaman ini.
          </p>
          <div className="mt-4 p-4 rounded-2xl bg-[#F8F7F0] border border-neutral-200/80 space-y-2 text-sm">
            <div className="flex items-center gap-2 font-semibold text-[#202520]">
              <Mail className="w-4 h-4 text-[#174F3B]" />
              <span>Email Dukungan Resmi:</span>
              <a href={`mailto:${support.email}`} className="text-[#174F3B] hover:underline break-all">
                {support.email}
              </a>
            </div>
            {support.whatsappUrl && (
              <div className="flex items-center gap-2">
                <ExternalLink className="w-4 h-4 text-[#174F3B] shrink-0" />
                <a
                  href={support.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#174F3B] font-semibold hover:underline"
                >
                  Hubungi Helpdesk WhatsApp Resmi e cukur
                </a>
              </div>
            )}
          </div>
        </>
      )
    }
  ];

  return (
    <div className="min-h-screen bg-[#F8F7F0] text-[#202520] font-sans antialiased">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-[#F8F7F0]/90 backdrop-blur-md border-b border-neutral-200/70">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center">
            <Logo variant="horizontal" size="md" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174F3B] hover:text-[#103D2E] px-3 py-1.5 rounded-full bg-white border border-neutral-200/80 shadow-2xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </header>

      {/* Main Document */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#DCE9DC] text-[#174F3B] text-xs font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Dokumen Resmi Platform</span>
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#202520] tracking-tight">
            Kebijakan Privasi
          </h1>
          <p className="text-sm text-[#737A73]">
            Terakhir diperbarui: <strong className="text-[#202520]">27 Desember 2026</strong> &bull; Berlaku untuk seluruh layanan <strong>e cukur</strong> ({appDomain})
          </p>
        </div>

        {/* Quick Table of Contents */}
        <nav aria-label="Daftar isi kebijakan privasi" className="bg-white rounded-2xl border border-neutral-200/80 p-5 shadow-2xs">
          <p className="text-[11px] font-mono uppercase tracking-wider text-[#737A73] font-bold mb-3">
            Ringkasan Isi
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
            {sections.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="text-[#174F3B] hover:underline font-medium py-0.5"
              >
                {s.title}
              </a>
            ))}
          </div>
        </nav>

        {/* Sections */}
        <div className="bg-white rounded-[28px] border border-neutral-200/80 p-6 sm:p-10 shadow-sm space-y-8">
          {sections.map((sec) => (
            <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-3">
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#202520]">
                {sec.title}
              </h2>
              <div className="text-sm text-neutral-700 leading-relaxed space-y-3">
                {sec.body}
              </div>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-[#737A73]">
          <span>Lihat juga dokumen terkait:</span>
          <Link to="/syarat-ketentuan" className="font-semibold text-[#174F3B] hover:underline">
            Syarat &amp; Ketentuan Layanan &rarr;
          </Link>
        </div>
      </main>
    </div>
  );
}
