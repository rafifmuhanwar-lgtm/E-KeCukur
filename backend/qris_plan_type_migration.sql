-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- MIGRATION: Izinkan tipe pembayaran PLAN_* di tabel qris_payments
-- Jalankan 1x di SQL Editor dashboard Supabase Anda.
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

DO $$
DECLARE
  v_conname TEXT;
BEGIN
  -- Cari & hapus constraint CHECK lama pada kolom type (biasanya qris_payments_type_check)
  FOR v_conname IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'qris_payments'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%type%'
  LOOP
    EXECUTE format('ALTER TABLE public.qris_payments DROP CONSTRAINT IF EXISTS %I', v_conname);
  END LOOP;

  -- Tambahkan constraint CHECK baru yang mendukung BOOKING, TIP, dan PLAN_*
  ALTER TABLE public.qris_payments
    ADD CONSTRAINT qris_payments_type_check
    CHECK (
      type IN ('BOOKING', 'TIP')
      OR type ~ '^PLAN_(BARBER|CAPSTER)(_[0-9]+M)?$'
    );
END $$;
