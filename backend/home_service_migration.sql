-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
-- E-KeCukur Migration: Home Service (Cukur Panggilan) & Ongkir Jarak
-- Jalankan skrip ini di SQL Editor Supabase Dashboard Anda.
-- ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

BEGIN;

-- 1. Pastikan kolom capster & pendukung Home Service tersedia di tabel public.bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS capster_id TEXT,
  ADD COLUMN IF NOT EXISTS capster_name TEXT,
  ADD COLUMN IF NOT EXISTS booking_mode TEXT DEFAULT 'studio',
  ADD COLUMN IF NOT EXISTS service_price NUMERIC,
  ADD COLUMN IF NOT EXISTS shipping_fee NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC,
  ADD COLUMN IF NOT EXISTS customer_address TEXT,
  ADD COLUMN IF NOT EXISTS customer_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS customer_lng DOUBLE PRECISION;

-- 2. Tambah kolom service_mode di tabel public.services (opsional, untuk katalog global)
ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS service_mode TEXT DEFAULT 'studio';

-- 2b. Pastikan trigger reserve_booking_slot & fungsi ketersediaan capster sinkron dengan kolom capster_id
CREATE OR REPLACE FUNCTION public.reserve_booking_slot()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_lock_key BIGINT;
BEGIN
  IF NEW.booking_date IS NULL OR NEW.start_time IS NULL OR NEW.end_time IS NULL
    OR NEW.end_time <= NEW.start_time THEN
    RAISE EXCEPTION 'Invalid booking schedule' USING ERRCODE = '22023';
  END IF;

  v_lock_key := hashtextextended(
    COALESCE(NEW.barber_id::TEXT, '') || '|' ||
    LOWER(BTRIM(COALESCE(NEW.barber_name, ''))) || '|' ||
    NEW.booking_date::TEXT,
    0
  );
  PERFORM pg_advisory_xact_lock(v_lock_key);

  IF EXISTS (
    SELECT 1
    FROM public.bookings AS existing
    WHERE existing.barber_id IS NOT DISTINCT FROM NEW.barber_id
      AND LOWER(BTRIM(COALESCE(existing.barber_name, ''))) =
          LOWER(BTRIM(COALESCE(NEW.barber_name, '')))
      AND existing.booking_date = NEW.booking_date
      AND UPPER(COALESCE(existing.booking_status, 'CONFIRMED')) NOT IN (
        'CANCELLED', 'EXPIRED', 'COMPLETED'
      )
      AND NOT (
        UPPER(COALESCE(existing.booking_status, '')) = 'PENDING_PAYMENT'
        AND UPPER(COALESCE(existing.payment_status, 'UNPAID')) = 'UNPAID'
        AND existing.created_at <= NOW() - INTERVAL '15 minutes'
      )
      AND (
        existing.capster_id IS NULL
        OR NEW.capster_id IS NULL
        OR existing.capster_id = NEW.capster_id
      )
      AND NEW.start_time < COALESCE(existing.end_time, existing.start_time + INTERVAL '45 minutes')
      AND NEW.end_time > existing.start_time
  ) THEN
    RAISE EXCEPTION 'Selected capster slot is no longer available' USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_public_booking_availability(
  p_barber_id UUID,
  p_booking_date DATE,
  p_barber_name TEXT DEFAULT NULL
)
RETURNS TABLE (
  barber_id UUID,
  barber_name TEXT,
  booking_date DATE,
  start_time TIME,
  end_time TIME,
  booking_status TEXT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    b.barber_id,
    b.barber_name,
    b.booking_date,
    b.start_time,
    b.end_time,
    b.booking_status
  FROM public.bookings AS b
  WHERE b.barber_id IS NOT DISTINCT FROM p_barber_id
    AND b.booking_date = p_booking_date
    AND (
      p_barber_name IS NULL
      OR LOWER(BTRIM(COALESCE(b.barber_name, ''))) = LOWER(BTRIM(p_barber_name))
    )
    AND UPPER(COALESCE(b.booking_status, 'CONFIRMED')) NOT IN (
      'CANCELLED', 'EXPIRED', 'COMPLETED'
    )
    AND NOT (
      UPPER(COALESCE(b.booking_status, '')) = 'PENDING_PAYMENT'
      AND UPPER(COALESCE(b.payment_status, 'UNPAID')) = 'UNPAID'
      AND b.created_at <= NOW() - INTERVAL '15 minutes'
    );
$$;

REVOKE ALL ON FUNCTION public.get_public_booking_availability(UUID, DATE, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_booking_availability(UUID, DATE, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_capster_booking_availability(
  p_barber_id UUID,
  p_booking_date DATE,
  p_barber_name TEXT,
  p_capster_id TEXT
)
RETURNS TABLE (
  start_time TIME,
  end_time TIME,
  booking_status TEXT
)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    b.start_time,
    b.end_time,
    b.booking_status
  FROM public.bookings AS b
  WHERE b.barber_id IS NOT DISTINCT FROM p_barber_id
    AND b.booking_date = p_booking_date
    AND (
      p_barber_name IS NULL
      OR LOWER(BTRIM(COALESCE(b.barber_name, ''))) = LOWER(BTRIM(p_barber_name))
    )
    AND (b.capster_id IS NULL OR b.capster_id = p_capster_id)
    AND UPPER(COALESCE(b.booking_status, 'CONFIRMED')) NOT IN (
      'CANCELLED', 'EXPIRED', 'COMPLETED'
    )
    AND NOT (
      UPPER(COALESCE(b.booking_status, '')) = 'PENDING_PAYMENT'
      AND UPPER(COALESCE(b.payment_status, 'UNPAID')) = 'UNPAID'
      AND b.created_at <= NOW() - INTERVAL '15 minutes'
    );
$$;

REVOKE ALL ON FUNCTION public.get_public_capster_booking_availability(UUID, DATE, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_capster_booking_availability(UUID, DATE, TEXT, TEXT) TO anon, authenticated;

-- 2c. Fungsi pembatalan otomatis booking yang belum dibayar (saat modal QRIS ditutup / dibatalkan pelanggan)
CREATE OR REPLACE FUNCTION public.cancel_pending_guest_booking(
  p_booking_id UUID,
  p_ticket_token TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_updated BOOLEAN := FALSE;
BEGIN
  IF p_booking_id IS NULL OR NULLIF(BTRIM(p_ticket_token), '') IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE public.bookings
  SET booking_status = 'CANCELLED',
      updated_at = NOW()
  WHERE id = p_booking_id
    AND UPPER(COALESCE(booking_status, '')) = 'PENDING_PAYMENT'
    AND UPPER(COALESCE(payment_status, 'UNPAID')) = 'UNPAID'
    AND ticket_token_hash IS NOT NULL
    AND ticket_token_hash = ENCODE(
      DIGEST(CONVERT_TO(p_ticket_token, 'UTF8'), 'sha256'),
      'hex'
    );

  IF FOUND THEN
    v_updated := TRUE;
    UPDATE public.qris_payments
    SET status = 'EXPIRED',
        updated_at = NOW()
    WHERE booking_id = p_booking_id::TEXT
      AND status = 'PENDING';
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_pending_guest_booking(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_pending_guest_booking(UUID, TEXT) TO anon, authenticated;

-- 3. Update fungsi tracking tiket agar mengembalikan info Home Service & ongkir
CREATE OR REPLACE FUNCTION public.get_booking_tracking(
  p_booking_id UUID,
  p_ticket_token TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT JSONB_BUILD_OBJECT(
    'booking',
    JSONB_BUILD_OBJECT(
      'id', b.id,
      'customerName', b.customer_name,
      'customerPhone', b.customer_phone,
      'barberId', b.barber_id,
      'barberName', b.barber_name,
      'capsterId', b.capster_id,
      'capsterName', b.capster_name,
      'serviceName', b.service_name,
      'date', b.booking_date,
      'startTime', b.start_time,
      'endTime', b.end_time,
      'status', b.booking_status,
      'paymentMethod', b.payment_method,
      'paymentStatus', b.payment_status,
      'price', b.total_price,
      'bookingMode', COALESCE(b.booking_mode, 'studio'),
      'servicePrice', COALESCE(b.service_price, b.total_price),
      'shippingFee', COALESCE(b.shipping_fee, 0),
      'distanceKm', b.distance_km,
      'customerAddress', b.customer_address,
      'customerLat', b.customer_lat,
      'customerLng', b.customer_lng,
      'createdAt', b.created_at,
      'updatedAt', b.updated_at
    ),
    'history',
    COALESCE((
      SELECT JSONB_AGG(
        JSONB_BUILD_OBJECT(
          'previousStatus', h.previous_status,
          'newStatus', h.new_status,
          'changedAt', h.changed_at,
          'notes', h.notes
        )
        ORDER BY h.changed_at ASC
      )
      FROM public.booking_status_history AS h
      WHERE h.booking_id = b.id
    ), '[]'::JSONB)
  )
  INTO v_result
  FROM public.bookings AS b
  WHERE b.id = p_booking_id
    AND (
      (
        b.ticket_token_hash IS NOT NULL
        AND p_ticket_token IS NOT NULL
        AND b.ticket_token_hash = ENCODE(
          DIGEST(CONVERT_TO(p_ticket_token, 'UTF8'), 'sha256'),
          'hex'
        )
      )
      OR public.is_booking_staff()
      OR b.customer_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.barbers AS barber
        WHERE barber.id = b.barber_id
          AND barber.user_id = auth.uid()
      )
    );

  RETURN v_result;
END;
$$;

-- 4. Update create_guest_booking_with_ticket untuk mendukung mode studio & home_service + validasi ongkir
DROP FUNCTION IF EXISTS public.create_guest_booking_with_ticket(
  TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TIME, TEXT, NUMERIC, TEXT
);

CREATE OR REPLACE FUNCTION public.create_guest_booking_with_ticket(
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_customer_email TEXT,
  p_barber_id UUID,
  p_barber_name TEXT,
  p_service_id TEXT,
  p_service_name TEXT,
  p_booking_date DATE,
  p_start_time TIME,
  p_payment_method TEXT,
  p_total_price NUMERIC,
  p_ticket_token TEXT,
  p_booking_mode TEXT DEFAULT 'studio',
  p_shipping_fee NUMERIC DEFAULT 0,
  p_distance_km NUMERIC DEFAULT NULL,
  p_customer_address TEXT DEFAULT NULL,
  p_customer_lat DOUBLE PRECISION DEFAULT NULL,
  p_customer_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_booking_id UUID;
  v_service_id UUID;
  v_service_name TEXT;
  v_service_price NUMERIC;
  v_duration_minutes INTEGER;
  v_end_time TIME;
  v_barber_name TEXT;
  v_barber_services JSONB;
  v_barber_features JSONB;
  v_profile_service JSONB;
  v_service_mode TEXT;
  v_booking_mode TEXT;
  v_shipping_fee NUMERIC;
  v_expected_total NUMERIC;
  v_price_difference NUMERIC;
  v_lock_key BIGINT;
  v_hs_cfg JSONB;
  v_max_radius NUMERIC;
BEGIN
  IF NULLIF(BTRIM(p_customer_name), '') IS NULL
    OR NULLIF(BTRIM(p_customer_phone), '') IS NULL
    OR p_booking_date IS NULL
    OR p_start_time IS NULL
    OR p_total_price IS NULL
    OR p_total_price <= 0
    OR p_payment_method IS NULL
    OR p_payment_method NOT IN ('CASH', 'QRIS', 'Tunai')
    OR p_ticket_token IS NULL
    OR LENGTH(p_ticket_token) < 32 THEN
    RAISE EXCEPTION 'Invalid booking details' USING ERRCODE = '22023';
  END IF;

  IF p_booking_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::DATE
    OR (
      p_booking_date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::DATE
      AND p_start_time <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::TIME
    ) THEN
    RAISE EXCEPTION 'Booking time must be in the future' USING ERRCODE = '22023';
  END IF;

  v_booking_mode := CASE
    WHEN LOWER(COALESCE(p_booking_mode, 'studio')) = 'home_service' THEN 'home_service'
    ELSE 'studio'
  END;
  v_shipping_fee := CASE
    WHEN v_booking_mode = 'home_service' THEN GREATEST(0, COALESCE(p_shipping_fee, 0))
    ELSE 0
  END;

  IF p_barber_id IS NOT NULL THEN
    SELECT name, services, features
    INTO v_barber_name, v_barber_services, v_barber_features
    FROM public.barbers
    WHERE id = p_barber_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected barbershop is not available' USING ERRCODE = '22023';
    END IF;

    SELECT service.value
    INTO v_profile_service
    FROM JSONB_ARRAY_ELEMENTS(
      CASE
        WHEN JSONB_TYPEOF(v_barber_services) = 'array' THEN v_barber_services
        ELSE '[]'::JSONB
      END
    ) AS service(value)
    WHERE service.value ->> 'id' = p_service_id
      AND COALESCE(
        NULLIF(service.value ->> 'is_active', '')::BOOLEAN,
        NULLIF(service.value ->> 'active', '')::BOOLEAN,
        TRUE
      )
    LIMIT 1;

    IF v_profile_service IS NULL THEN
      RAISE EXCEPTION 'Selected service is not offered by this barbershop' USING ERRCODE = '22023';
    END IF;

    v_service_mode := LOWER(COALESCE(
      NULLIF(v_profile_service ->> 'serviceMode', ''),
      NULLIF(v_profile_service ->> 'service_mode', ''),
      'studio'
    ));

    IF v_booking_mode = 'home_service' AND v_service_mode = 'studio' THEN
      RAISE EXCEPTION 'This service is locked to Studio / Barber location only' USING ERRCODE = '22023';
    END IF;
    IF v_booking_mode = 'studio' AND v_service_mode = 'home_service' THEN
      RAISE EXCEPTION 'This service is locked to Home Service only' USING ERRCODE = '22023';
    END IF;

    IF v_booking_mode = 'home_service' THEN
      IF NULLIF(BTRIM(p_customer_address), '') IS NULL
        OR p_customer_lat IS NULL
        OR p_customer_lng IS NULL
        OR p_distance_km IS NULL
        OR p_distance_km <= 0 THEN
        RAISE EXCEPTION 'Customer address, coordinates, and valid distance are required for Home Service' USING ERRCODE = '22023';
      END IF;
      v_hs_cfg := COALESCE(v_barber_features -> 'homeService', '{}'::JSONB);
      v_max_radius := GREATEST(1, COALESCE(NULLIF(v_hs_cfg ->> 'maxRadiusKm', '')::NUMERIC, 15));
      IF p_distance_km > (v_max_radius + 0.5) THEN
        RAISE EXCEPTION 'Distance exceeds maximum Home Service radius' USING ERRCODE = '22023';
      END IF;
      DECLARE
        v_origin_lat NUMERIC := NULLIF(v_barber_features -> 'locationCoords' ->> 'lat', '')::NUMERIC;
        v_origin_lng NUMERIC := NULLIF(v_barber_features -> 'locationCoords' ->> 'lng', '')::NUMERIC;
        v_straight_km NUMERIC;
        v_price_per_km NUMERIC := GREATEST(0, COALESCE(NULLIF(v_hs_cfg ->> 'pricePerKm', '')::NUMERIC, 3000));
        v_free_radius NUMERIC := GREATEST(0, COALESCE(NULLIF(v_hs_cfg ->> 'freeRadiusKm', '')::NUMERIC, 0));
        v_min_fee NUMERIC := GREATEST(0, COALESCE(NULLIF(v_hs_cfg ->> 'minShippingFee', '')::NUMERIC, 5000));
        v_billable_km NUMERIC := GREATEST(0, p_distance_km - v_free_radius);
        v_expected_fee NUMERIC;
      BEGIN
        IF v_origin_lat IS NOT NULL AND v_origin_lng IS NOT NULL THEN
          v_straight_km := 6371.0 * 2.0 * ASIN(SQRT(
            POWER(SIN(RADIANS(p_customer_lat - v_origin_lat) / 2.0), 2) +
            COS(RADIANS(v_origin_lat)) * COS(RADIANS(p_customer_lat)) *
            POWER(SIN(RADIANS(p_customer_lng - v_origin_lng) / 2.0), 2)
          ));
          IF p_distance_km < (v_straight_km * 0.85 - 0.2) THEN
            RAISE EXCEPTION 'Reported distance is lower than geographic minimum distance' USING ERRCODE = '22023';
          END IF;
        END IF;

        IF v_billable_km <= 0 THEN
          v_expected_fee := 0;
        ELSE
          v_expected_fee := GREATEST(v_min_fee, ROUND((v_billable_km * v_price_per_km) / 500.0) * 500);
        END IF;
        IF ABS(v_shipping_fee - v_expected_fee) > 500 THEN
          RAISE EXCEPTION 'Shipping fee does not match distance calculation' USING ERRCODE = '22023';
        END IF;
      END;
    END IF;
  END IF;

  IF p_service_id IS NOT NULL
    AND p_service_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_service_id := p_service_id::UUID;
    SELECT name, price, duration_minutes
    INTO v_service_name, v_service_price, v_duration_minutes
    FROM public.services
    WHERE id = v_service_id
      AND is_active = TRUE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected service is unavailable' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_service_price IS NULL
    AND v_profile_service IS NOT NULL
    AND NOT COALESCE(
      p_service_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
      FALSE
    ) THEN
    v_service_name := NULLIF(BTRIM(v_profile_service ->> 'name'), '');
    v_service_price := NULLIF(v_profile_service ->> 'price', '')::NUMERIC;
    IF COALESCE(v_profile_service ->> 'duration_minutes', '') ~ '^[0-9]+$' THEN
      v_duration_minutes := (v_profile_service ->> 'duration_minutes')::INTEGER;
    ELSIF REGEXP_REPLACE(COALESCE(v_profile_service ->> 'duration', ''), '[^0-9]', '', 'g') <> '' THEN
      v_duration_minutes := REGEXP_REPLACE(v_profile_service ->> 'duration', '[^0-9]', '', 'g')::INTEGER;
    END IF;
  END IF;

  IF v_service_name IS NULL OR v_service_price IS NULL
    OR v_duration_minutes IS NULL OR v_duration_minutes <= 0
    OR v_service_price <= 0 THEN
    RAISE EXCEPTION 'Selected service is unavailable or invalid' USING ERRCODE = '22023';
  END IF;

  v_expected_total := v_service_price + v_shipping_fee;
  v_price_difference := p_total_price - v_expected_total;
  IF (p_payment_method IN ('CASH', 'Tunai') AND v_price_difference <> 0)
    OR (p_payment_method = 'QRIS' AND (
      v_price_difference < 0
      OR (v_price_difference <> 0 AND v_price_difference NOT BETWEEN 100 AND 998)
    )) THEN
    RAISE EXCEPTION 'Booking total does not match the selected service price' USING ERRCODE = '22023';
  END IF;

  v_end_time := p_start_time + MAKE_INTERVAL(mins => v_duration_minutes);
  IF v_end_time <= p_start_time THEN
    RAISE EXCEPTION 'Booking cannot end on the following day' USING ERRCODE = '22023';
  END IF;

  v_barber_name := COALESCE(NULLIF(BTRIM(v_barber_name), ''), NULLIF(BTRIM(p_barber_name), ''));
  v_lock_key := HASHTEXTEXTENDED(
    COALESCE(p_barber_id::TEXT, '') || '|' ||
    LOWER(BTRIM(COALESCE(v_barber_name, ''))) || '|' ||
    p_booking_date::TEXT,
    0
  );
  PERFORM PG_ADVISORY_XACT_LOCK(v_lock_key);

  -- Otomatis tandai kedaluwarsa untuk tagihan QRIS belum dibayar > 15 menit
  UPDATE public.bookings AS expired_row
  SET booking_status = 'EXPIRED',
      updated_at = NOW()
  WHERE expired_row.barber_id IS NOT DISTINCT FROM p_barber_id
    AND LOWER(BTRIM(COALESCE(expired_row.barber_name, ''))) =
        LOWER(BTRIM(COALESCE(v_barber_name, '')))
    AND expired_row.booking_date = p_booking_date
    AND UPPER(COALESCE(expired_row.booking_status, '')) = 'PENDING_PAYMENT'
    AND UPPER(COALESCE(expired_row.payment_status, 'UNPAID')) = 'UNPAID'
    AND expired_row.created_at <= NOW() - INTERVAL '15 minutes';

  IF EXISTS (
    SELECT 1
    FROM public.bookings AS existing
    WHERE existing.barber_id IS NOT DISTINCT FROM p_barber_id
      AND LOWER(BTRIM(COALESCE(existing.barber_name, ''))) =
          LOWER(BTRIM(COALESCE(v_barber_name, '')))
      AND existing.booking_date = p_booking_date
      AND UPPER(COALESCE(existing.booking_status, 'CONFIRMED')) NOT IN (
        'CANCELLED', 'EXPIRED', 'COMPLETED'
      )
      AND NOT (
        UPPER(COALESCE(existing.booking_status, '')) = 'PENDING_PAYMENT'
        AND UPPER(COALESCE(existing.payment_status, 'UNPAID')) = 'UNPAID'
        AND existing.created_at <= NOW() - INTERVAL '15 minutes'
      )
      AND p_start_time < COALESCE(
        existing.end_time,
        existing.start_time + MAKE_INTERVAL(mins => 45)
      )
      AND v_end_time > existing.start_time
  ) THEN
    RAISE EXCEPTION 'Selected capster slot is no longer available' USING ERRCODE = '23P01';
  END IF;

  INSERT INTO public.bookings (
    customer_id,
    customer_name,
    customer_phone,
    customer_email,
    barber_id,
    barber_name,
    service_id,
    service_name,
    booking_date,
    start_time,
    end_time,
    booking_status,
    payment_method,
    payment_status,
    total_price,
    booking_mode,
    service_price,
    shipping_fee,
    distance_km,
    customer_address,
    customer_lat,
    customer_lng,
    booking_source,
    ticket_token_hash
  )
  VALUES (
    (SELECT u.id FROM public.users AS u WHERE u.id = auth.uid()),
    BTRIM(p_customer_name),
    BTRIM(p_customer_phone),
    NULLIF(BTRIM(p_customer_email), ''),
    p_barber_id,
    v_barber_name,
    v_service_id,
    v_service_name,
    p_booking_date,
    p_start_time,
    v_end_time,
    CASE WHEN p_payment_method = 'QRIS' THEN 'PENDING_PAYMENT' ELSE 'CONFIRMED' END,
    CASE WHEN p_payment_method = 'QRIS' THEN 'QRIS' ELSE 'CASH' END,
    'UNPAID',
    p_total_price,
    v_booking_mode,
    v_service_price,
    v_shipping_fee,
    p_distance_km,
    NULLIF(BTRIM(p_customer_address), ''),
    p_customer_lat,
    p_customer_lng,
    'ONLINE',
    ENCODE(DIGEST(CONVERT_TO(p_ticket_token, 'UTF8'), 'sha256'), 'hex')
  )
  RETURNING id INTO v_booking_id;

  RETURN v_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_guest_booking_with_ticket(
  TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TIME, TEXT, NUMERIC, TEXT,
  TEXT, NUMERIC, NUMERIC, TEXT, DOUBLE PRECISION, DOUBLE PRECISION
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_guest_booking_with_ticket(
  TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TIME, TEXT, NUMERIC, TEXT,
  TEXT, NUMERIC, NUMERIC, TEXT, DOUBLE PRECISION, DOUBLE PRECISION
) TO anon, authenticated;

-- 5. Update create_guest_booking_with_capster untuk mendukung mode studio & home_service + validasi ongkir
DROP FUNCTION IF EXISTS public.create_guest_booking_with_capster(
  TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TIME, TEXT, NUMERIC, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION public.create_guest_booking_with_capster(
  p_customer_name TEXT,
  p_customer_phone TEXT,
  p_customer_email TEXT,
  p_barber_id UUID,
  p_barber_name TEXT,
  p_service_id TEXT,
  p_service_name TEXT,
  p_booking_date DATE,
  p_start_time TIME,
  p_payment_method TEXT,
  p_total_price NUMERIC,
  p_ticket_token TEXT,
  p_capster_id TEXT,
  p_booking_mode TEXT DEFAULT 'studio',
  p_shipping_fee NUMERIC DEFAULT 0,
  p_distance_km NUMERIC DEFAULT NULL,
  p_customer_address TEXT DEFAULT NULL,
  p_customer_lat DOUBLE PRECISION DEFAULT NULL,
  p_customer_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_booking_id UUID;
  v_service_id UUID;
  v_service_name TEXT;
  v_service_price NUMERIC;
  v_duration_minutes INTEGER;
  v_end_time TIME;
  v_barber_name TEXT;
  v_barber_services JSONB;
  v_barber_features JSONB;
  v_team_members JSONB;
  v_profile_service JSONB;
  v_capster JSONB;
  v_capster_name TEXT;
  v_service_mode TEXT;
  v_booking_mode TEXT;
  v_shipping_fee NUMERIC;
  v_expected_total NUMERIC;
  v_price_difference NUMERIC;
  v_lock_key BIGINT;
  v_hs_cfg JSONB;
  v_max_radius NUMERIC;
BEGIN
  IF NULLIF(BTRIM(p_customer_name), '') IS NULL
    OR NULLIF(BTRIM(p_customer_phone), '') IS NULL
    OR p_booking_date IS NULL
    OR p_start_time IS NULL
    OR p_total_price IS NULL
    OR p_total_price <= 0
    OR p_payment_method IS NULL
    OR p_payment_method NOT IN ('CASH', 'QRIS', 'Tunai')
    OR p_ticket_token IS NULL
    OR LENGTH(p_ticket_token) < 32
    OR NULLIF(BTRIM(p_capster_id), '') IS NULL THEN
    RAISE EXCEPTION 'Invalid booking details' USING ERRCODE = '22023';
  END IF;

  IF p_booking_date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::DATE
    OR (
      p_booking_date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::DATE
      AND p_start_time <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::TIME
    ) THEN
    RAISE EXCEPTION 'Booking time must be in the future' USING ERRCODE = '22023';
  END IF;

  IF p_barber_id IS NULL THEN
    RAISE EXCEPTION 'Selected barbershop is not available' USING ERRCODE = '22023';
  END IF;

  v_booking_mode := CASE
    WHEN LOWER(COALESCE(p_booking_mode, 'studio')) = 'home_service' THEN 'home_service'
    ELSE 'studio'
  END;
  v_shipping_fee := CASE
    WHEN v_booking_mode = 'home_service' THEN GREATEST(0, COALESCE(p_shipping_fee, 0))
    ELSE 0
  END;

  SELECT name, services, features, team_members
  INTO v_barber_name, v_barber_services, v_barber_features, v_team_members
  FROM public.barbers
  WHERE id = p_barber_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected barbershop is not available' USING ERRCODE = '22023';
  END IF;

  SELECT member.value
  INTO v_capster
  FROM JSONB_ARRAY_ELEMENTS(
    CASE
      WHEN JSONB_TYPEOF(v_team_members) = 'array' THEN v_team_members
      ELSE '[]'::JSONB
    END
  ) AS member(value)
  WHERE member.value ->> 'id' = p_capster_id
  LIMIT 1;

  IF v_capster IS NULL THEN
    RAISE EXCEPTION 'Selected capster is not available' USING ERRCODE = '22023';
  END IF;

  IF UPPER(COALESCE(v_capster ->> 'status', 'AVAILABLE')) <> 'AVAILABLE' THEN
    RAISE EXCEPTION 'Selected capster is currently unavailable' USING ERRCODE = '23P01';
  END IF;

  v_capster_name := NULLIF(BTRIM(v_capster ->> 'name'), '');
  IF v_capster_name IS NULL THEN
    RAISE EXCEPTION 'Selected capster is invalid' USING ERRCODE = '22023';
  END IF;

  SELECT service.value
  INTO v_profile_service
  FROM JSONB_ARRAY_ELEMENTS(
    CASE
      WHEN JSONB_TYPEOF(v_barber_services) = 'array' THEN v_barber_services
      ELSE '[]'::JSONB
    END
  ) AS service(value)
  WHERE service.value ->> 'id' = p_service_id
    AND COALESCE(
      NULLIF(service.value ->> 'is_active', '')::BOOLEAN,
      NULLIF(service.value ->> 'active', '')::BOOLEAN,
      TRUE
    )
  LIMIT 1;

  IF v_profile_service IS NULL THEN
    RAISE EXCEPTION 'Selected service is not offered by this barbershop' USING ERRCODE = '22023';
  END IF;

  v_service_mode := LOWER(COALESCE(
    NULLIF(v_profile_service ->> 'serviceMode', ''),
    NULLIF(v_profile_service ->> 'service_mode', ''),
    'studio'
  ));

  IF v_booking_mode = 'home_service' AND v_service_mode = 'studio' THEN
    RAISE EXCEPTION 'This service is locked to Studio / Barber location only' USING ERRCODE = '22023';
  END IF;
  IF v_booking_mode = 'studio' AND v_service_mode = 'home_service' THEN
    RAISE EXCEPTION 'This service is locked to Home Service only' USING ERRCODE = '22023';
  END IF;

  IF v_booking_mode = 'home_service' THEN
    IF NULLIF(BTRIM(p_customer_address), '') IS NULL
      OR p_customer_lat IS NULL
      OR p_customer_lng IS NULL
      OR p_distance_km IS NULL
      OR p_distance_km <= 0 THEN
      RAISE EXCEPTION 'Customer address, coordinates, and valid distance are required for Home Service' USING ERRCODE = '22023';
    END IF;
    v_hs_cfg := COALESCE(v_barber_features -> 'homeService', '{}'::JSONB);
    v_max_radius := GREATEST(1, COALESCE(NULLIF(v_hs_cfg ->> 'maxRadiusKm', '')::NUMERIC, 15));
    IF p_distance_km > (v_max_radius + 0.5) THEN
      RAISE EXCEPTION 'Distance exceeds maximum Home Service radius' USING ERRCODE = '22023';
    END IF;
    DECLARE
      v_origin_lat NUMERIC := NULLIF(v_barber_features -> 'locationCoords' ->> 'lat', '')::NUMERIC;
      v_origin_lng NUMERIC := NULLIF(v_barber_features -> 'locationCoords' ->> 'lng', '')::NUMERIC;
      v_straight_km NUMERIC;
      v_price_per_km NUMERIC := GREATEST(0, COALESCE(NULLIF(v_hs_cfg ->> 'pricePerKm', '')::NUMERIC, 3000));
      v_free_radius NUMERIC := GREATEST(0, COALESCE(NULLIF(v_hs_cfg ->> 'freeRadiusKm', '')::NUMERIC, 0));
      v_min_fee NUMERIC := GREATEST(0, COALESCE(NULLIF(v_hs_cfg ->> 'minShippingFee', '')::NUMERIC, 5000));
      v_billable_km NUMERIC := GREATEST(0, p_distance_km - v_free_radius);
      v_expected_fee NUMERIC;
    BEGIN
      IF v_origin_lat IS NOT NULL AND v_origin_lng IS NOT NULL THEN
        v_straight_km := 6371.0 * 2.0 * ASIN(SQRT(
          POWER(SIN(RADIANS(p_customer_lat - v_origin_lat) / 2.0), 2) +
          COS(RADIANS(v_origin_lat)) * COS(RADIANS(p_customer_lat)) *
          POWER(SIN(RADIANS(p_customer_lng - v_origin_lng) / 2.0), 2)
        ));
        IF p_distance_km < (v_straight_km * 0.85 - 0.2) THEN
          RAISE EXCEPTION 'Reported distance is lower than geographic minimum distance' USING ERRCODE = '22023';
        END IF;
      END IF;

      IF v_billable_km <= 0 THEN
        v_expected_fee := 0;
      ELSE
        v_expected_fee := GREATEST(v_min_fee, ROUND((v_billable_km * v_price_per_km) / 500.0) * 500);
      END IF;
      IF ABS(v_shipping_fee - v_expected_fee) > 500 THEN
        RAISE EXCEPTION 'Shipping fee does not match distance calculation' USING ERRCODE = '22023';
      END IF;
    END;
  END IF;

  IF p_service_id IS NOT NULL
    AND p_service_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_service_id := p_service_id::UUID;
    SELECT name, price, duration_minutes
    INTO v_service_name, v_service_price, v_duration_minutes
    FROM public.services
    WHERE id = v_service_id
      AND is_active = TRUE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected service is unavailable' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_service_price IS NULL
    AND v_profile_service IS NOT NULL
    AND NOT COALESCE(
      p_service_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$',
      FALSE
    ) THEN
    v_service_name := NULLIF(BTRIM(v_profile_service ->> 'name'), '');
    v_service_price := NULLIF(v_profile_service ->> 'price', '')::NUMERIC;
    IF COALESCE(v_profile_service ->> 'duration_minutes', '') ~ '^[0-9]+$' THEN
      v_duration_minutes := (v_profile_service ->> 'duration_minutes')::INTEGER;
    ELSIF REGEXP_REPLACE(COALESCE(v_profile_service ->> 'duration', ''), '[^0-9]', '', 'g') <> '' THEN
      v_duration_minutes := REGEXP_REPLACE(v_profile_service ->> 'duration', '[^0-9]', '', 'g')::INTEGER;
    END IF;
  END IF;

  IF v_service_name IS NULL OR v_service_price IS NULL
    OR v_duration_minutes IS NULL OR v_duration_minutes <= 0
    OR v_service_price <= 0 THEN
    RAISE EXCEPTION 'Selected service is unavailable or invalid' USING ERRCODE = '22023';
  END IF;

  v_expected_total := v_service_price + v_shipping_fee;
  v_price_difference := p_total_price - v_expected_total;
  IF (p_payment_method IN ('CASH', 'Tunai') AND v_price_difference <> 0)
    OR (p_payment_method = 'QRIS' AND (
      v_price_difference < 0
      OR (v_price_difference <> 0 AND v_price_difference NOT BETWEEN 100 AND 998)
    )) THEN
    RAISE EXCEPTION 'Booking total does not match the selected service price' USING ERRCODE = '22023';
  END IF;

  v_end_time := p_start_time + MAKE_INTERVAL(mins => v_duration_minutes);
  IF v_end_time <= p_start_time THEN
    RAISE EXCEPTION 'Booking cannot end on the following day' USING ERRCODE = '22023';
  END IF;

  v_barber_name := COALESCE(NULLIF(BTRIM(v_barber_name), ''), NULLIF(BTRIM(p_barber_name), ''));
  v_lock_key := HASHTEXTEXTENDED(
    COALESCE(p_barber_id::TEXT, '') || '|' ||
    LOWER(BTRIM(COALESCE(v_barber_name, ''))) || '|' ||
    p_booking_date::TEXT,
    0
  );
  PERFORM PG_ADVISORY_XACT_LOCK(v_lock_key);

  -- Otomatis tandai kedaluwarsa untuk tagihan QRIS belum dibayar > 15 menit
  UPDATE public.bookings AS expired_row
  SET booking_status = 'EXPIRED',
      updated_at = NOW()
  WHERE expired_row.barber_id IS NOT DISTINCT FROM p_barber_id
    AND LOWER(BTRIM(COALESCE(expired_row.barber_name, ''))) =
        LOWER(BTRIM(COALESCE(v_barber_name, '')))
    AND expired_row.booking_date = p_booking_date
    AND UPPER(COALESCE(expired_row.booking_status, '')) = 'PENDING_PAYMENT'
    AND UPPER(COALESCE(expired_row.payment_status, 'UNPAID')) = 'UNPAID'
    AND expired_row.created_at <= NOW() - INTERVAL '15 minutes';

  IF EXISTS (
    SELECT 1
    FROM public.bookings AS existing
    WHERE existing.barber_id IS NOT DISTINCT FROM p_barber_id
      AND LOWER(BTRIM(COALESCE(existing.barber_name, ''))) =
          LOWER(BTRIM(COALESCE(v_barber_name, '')))
      AND existing.booking_date = p_booking_date
      AND UPPER(COALESCE(existing.booking_status, 'CONFIRMED')) NOT IN (
        'CANCELLED', 'EXPIRED', 'COMPLETED'
      )
      AND NOT (
        UPPER(COALESCE(existing.booking_status, '')) = 'PENDING_PAYMENT'
        AND UPPER(COALESCE(existing.payment_status, 'UNPAID')) = 'UNPAID'
        AND existing.created_at <= NOW() - INTERVAL '15 minutes'
      )
      AND (existing.capster_id IS NULL OR existing.capster_id = p_capster_id)
      AND p_start_time < COALESCE(
        existing.end_time,
        existing.start_time + MAKE_INTERVAL(mins => 45)
      )
      AND v_end_time > existing.start_time
  ) THEN
    RAISE EXCEPTION 'Selected capster slot is no longer available' USING ERRCODE = '23P01';
  END IF;

  INSERT INTO public.bookings (
    customer_id,
    customer_name,
    customer_phone,
    customer_email,
    barber_id,
    barber_name,
    capster_id,
    capster_name,
    service_id,
    service_name,
    booking_date,
    start_time,
    end_time,
    booking_status,
    payment_method,
    payment_status,
    total_price,
    booking_mode,
    service_price,
    shipping_fee,
    distance_km,
    customer_address,
    customer_lat,
    customer_lng,
    booking_source,
    ticket_token_hash
  )
  VALUES (
    (SELECT u.id FROM public.users AS u WHERE u.id = auth.uid()),
    BTRIM(p_customer_name),
    BTRIM(p_customer_phone),
    NULLIF(BTRIM(p_customer_email), ''),
    p_barber_id,
    v_barber_name,
    p_capster_id,
    v_capster_name,
    v_service_id,
    v_service_name,
    p_booking_date,
    p_start_time,
    v_end_time,
    CASE WHEN p_payment_method = 'QRIS' THEN 'PENDING_PAYMENT' ELSE 'CONFIRMED' END,
    CASE WHEN p_payment_method = 'QRIS' THEN 'QRIS' ELSE 'CASH' END,
    'UNPAID',
    p_total_price,
    v_booking_mode,
    v_service_price,
    v_shipping_fee,
    p_distance_km,
    NULLIF(BTRIM(p_customer_address), ''),
    p_customer_lat,
    p_customer_lng,
    'ONLINE',
    ENCODE(DIGEST(CONVERT_TO(p_ticket_token, 'UTF8'), 'sha256'), 'hex')
  )
  RETURNING id INTO v_booking_id;

  RETURN v_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_guest_booking_with_capster(
  TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TIME, TEXT, NUMERIC, TEXT, TEXT,
  TEXT, NUMERIC, NUMERIC, TEXT, DOUBLE PRECISION, DOUBLE PRECISION
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_guest_booking_with_capster(
  TEXT, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, DATE, TIME, TEXT, NUMERIC, TEXT, TEXT,
  TEXT, NUMERIC, NUMERIC, TEXT, DOUBLE PRECISION, DOUBLE PRECISION
) TO anon, authenticated;

COMMIT;
