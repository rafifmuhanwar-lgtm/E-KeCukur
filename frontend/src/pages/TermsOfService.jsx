import React, { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, Mail } from 'lucide-react';
import Logo from '../components/Logo';
import { getAppDomain } from '../lib/domain';

function getSupportEmail() {
  try {
    const raw = localStorage.getItem('ecukur_platform_settings');
    const parsed = raw ? JSON.parse(raw) : null;
    return String(parsed?.supportEmail || 'noreply.ecukurstudio@gmail.com').trim();
  } catch {
    return 'noreply.ecukurstudio@gmail.com';
  }
}

export default function TermsOfService() {
  const appDomain = getAppDomain();
  const supportEmail = useMemo(() => getSupportEmail(), []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, []);

  const sections = [
    {
      id: 'penerimaan',
      title: '1. Penerimaan Syarat',
      body: (
        <p>
          Dengan mengakses atau menggunakan platform <strong>e cukur</strong> ({appDomain}), baik sebagai mitra barbershop/capster maupun pelanggan yang melakukan reservasi, Anda setuju untuk terikat oleh Syarat &amp; Ketentuan ini. Apabila Anda tidak menyetujui bagian mana pun dari syarat ini, mohon hentikan penggunaan layanan.
        </p>
      )
    },
    {
      id: 'layanan',
      title: '2. Ruang Lingkup Layanan',
      body: (
        <>
          <p>
            <strong>e cukur</strong> menyediakan perangkat lunak identitas digital dan manajemen operasional bagi industri pangkas rambut, meliputi halaman profil link-in-bio, katalog layanan &amp; portofolio, sistem reservasi jadwal anti-bentrok, kasir Walk-In POS, pembayaran QRIS, statistik bisnis, serta fitur Tip Kopi digital.
          </p>
          <p>
            Pelaksanaan jasa cukur rambut, ketepatan waktu kedatangan, serta kualitas layanan fisik sepenuhnya merupakan tanggung jawab masing-masing mitra barbershop/capster dan pelanggan.
          </p>
        </>
      )
    },
    {
      id: 'akun',
      title: '3. Akun &amp; Tanggung Jawab Mitra',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>Mitra wajib memberikan informasi yang akurat, jujur, dan terkini pada profil publik, daftar harga, serta jam operasional.</li>
          <li>Anda bertanggung jawab menjaga kerahasiaan akun, email, dan kata sandi Anda serta seluruh aktivitas yang dilakukan melalui akun tersebut.</li>
          <li>Dilarang mengklaim username/slug yang melanggar merek dagang pihak lain, mengandung konten ilegal, penipuan, atau menyesatkan pelanggan.</li>
          <li>Kami berhak menonaktifkan atau menangguhkan akun yang terbukti menyalahgunakan platform, memalsukan bukti pembayaran, atau melanggar hukum yang berlaku.</li>
        </ul>
      )
    },
    {
      id: 'booking-pembatalan',
      title: '4. Reservasi, Slot Jadwal &amp; Pembatalan',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>Sistem mengunci slot jam &amp; capster secara otomatis untuk mencegah bentrok antrean (double booking).</li>
          <li>Booking online dengan pembayaran QRIS wajib diselesaikan sesuai nominal tepat dalam batas waktu yang ditampilkan (15 menit). Apabila dibatalkan atau kedaluwarsa, slot otomatis dibebaskan.</li>
          <li>Pesanan yang belum dibayar atau dibatalkan tidak masuk ke daftar reservasi aktif maupun laporan omset mitra.</li>
          <li>Untuk layanan panggilan (Home Service), estimasi jarak dan ongkos transport dihitung berdasarkan titik koordinat yang dimasukkan pelanggan dan pengaturan tarif mitra.</li>
        </ul>
      )
    },
    {
      id: 'pembayaran-settlement',
      title: '5. Pembayaran QRIS, Settlement H+1 &amp; Penarikan Saldo',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Verifikasi Pembayaran:</strong> setiap transaksi QRIS menyertakan 3 digit kode unik untuk pencocokan. Status transaksi berubah menjadi berhasil setelah pembayaran terverifikasi oleh sistem/admin (bukan semata-mata karena menekan tombol konfirmasi).
          </li>
          <li>
            <strong>Settlement H+1:</strong> dana QRIS dan Tip yang terverifikasi lunas pada hari berjalan masuk ke <strong>Saldo Settlement (H+1)</strong> terlebih dahulu, dan otomatis berpindah ke <strong>Saldo Bisa Ditarik</strong> pada hari berikutnya.
          </li>
          <li>
            <strong>Penarikan Dana (Withdrawal):</strong> mitra dapat mengajukan pencairan dari <strong>Saldo Bisa Ditarik</strong> sesuai batas minimum penarikan yang berlaku pada platform. Pastikan nomor rekening/e-wallet dan nama pemilik sudah benar; kesalahan data rekening menjadi tanggung jawab mitra.
          </li>
          <li>
            <strong>Tunai Walk-In &amp; QRIS Pribadi Capster:</strong> transaksi tunai di tempat dan Tip yang dikirim melalui QRIS pribadi capster diterima langsung di luar pengelolaan dana platform, sehingga tidak masuk ke Saldo Bisa Ditarik platform.
          </li>
        </ul>
      )
    },
    {
      id: 'paket-langganan',
      title: '6. Paket Berlangganan',
      body: (
        <ul className="list-disc pl-5 space-y-2">
          <li>Platform menyediakan pilihan <strong>Paket Free</strong>, <strong>Paket Capster</strong>, dan <strong>Paket Barber</strong> dengan opsi durasi 1, 3, 6, atau 12 bulan sesuai tarif yang tertera di halaman harga.</li>
          <li>Aktivasi atau perpanjangan paket berlaku setelah pembayaran QRIS terverifikasi dan masa aktif diperpanjang sesuai durasi paket yang dibeli.</li>
          <li>Pembayaran langganan yang sudah aktif umumnya tidak dapat dikembalikan (non-refundable), kecuali terjadi kesalahan sistem atau penagihan ganda yang terverifikasi oleh tim admin.</li>
        </ul>
      )
    },
    {
      id: 'pemeliharaan',
      title: '7. Pemeliharaan &amp; Batasan Tanggung Jawab',
      body: (
        <p>
          Untuk menjaga keamanan dan peningkatan fitur, platform dapat sewaktu-waktu menjalani pemeliharaan berkala (maintenance mode) dengan pemberitahuan resmi di situs. Sejauh diizinkan oleh hukum yang berlaku, <strong>e cukur</strong> tidak bertanggung jawab atas kerugian tidak langsung akibat gangguan jaringan internet pengguna, keterlambatan mutasi antarbank, atau kelalaian penggunaan akun oleh pihak ketiga.
        </p>
      )
    },
    {
      id: 'kontak',
      title: '8. Perubahan Ketentuan &amp; Kontak',
      body: (
        <>
          <p>
            Syarat &amp; Ketentuan ini dapat diperbarui dari waktu ke waktu dan diatur berdasarkan hukum yang berlaku di Republik Indonesia. Pertanyaan, laporan kendala pembayaran, atau sengketa dapat dikirimkan ke dukungan resmi kami:
          </p>
          <div className="mt-4 p-4 rounded-2xl bg-[#F8F7F0] border border-neutral-200/80 flex items-center gap-2 text-sm font-semibold text-[#202520]">
            <Mail className="w-4 h-4 text-[#174F3B]" />
            <span>Email Resmi:</span>
            <a href={`mailto:${supportEmail}`} className="text-[#174F3B] hover:underline break-all">
              {supportEmail}
            </a>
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
            <FileText className="w-3.5 h-3.5" />
            <span>Ketentuan Penggunaan Resmi</span>
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[#202520] tracking-tight">
            Syarat &amp; Ketentuan
          </h1>
          <p className="text-sm text-[#737A73]">
            Terakhir diperbarui: <strong className="text-[#202520]">27 Desember 2026</strong> &bull; Berlaku untuk seluruh pengguna <strong>e cukur</strong> ({appDomain})
          </p>
        </div>

        {/* Quick Table of Contents */}
        <nav aria-label="Daftar isi syarat dan ketentuan" className="bg-white rounded-2xl border border-neutral-200/80 p-5 shadow-2xs">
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
          <Link to="/privasi" className="font-semibold text-[#174F3B] hover:underline">
            Kebijakan Privasi &rarr;
          </Link>
        </div>
      </main>
    </div>
  );
}
