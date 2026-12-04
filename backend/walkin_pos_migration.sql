-- Walk-in / Offline POS transaction support for Barbers & Barber Studios
BEGIN;

-- 1. Ensure reserve_booking_slot allows WALK_IN POS records without rejecting overlapping studio slots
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

  -- Walk-in POS transactions record on-the-spot offline/QRIS payments and should not collide with scheduled slots
  IF UPPER(COALESCE(NEW.booking_source, 'ONLINE')) = 'WALK_IN' THEN
    RETURN NEW;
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
      AND NEW.start_time < COALESCE(existing.end_time, existing.start_time + INTERVAL '45 minutes')
      AND NEW.end_time > existing.start_time
  ) THEN
    RAISE EXCEPTION 'Selected capster slot is no longer available' USING ERRCODE = '23P01';
  END IF;

  RETURN NEW;
END;
$$;

-- 2. RPC for authenticated Barber owners / staff to record Walk-In (Cash or QRIS) transactions
CREATE OR REPLACE FUNCTION public.create_barber_walkin_transaction(
  p_barber_id UUID,
  p_service_name TEXT,
  p_total_price NUMERIC,
  p_payment_method TEXT DEFAULT 'CASH',
  p_customer_name TEXT DEFAULT 'Pelanggan Walk-In',
  p_capster_id UUID DEFAULT NULL,
  p_capster_name TEXT DEFAULT NULL,
  p_service_id UUID DEFAULT NULL,
  p_booking_date DATE DEFAULT CURRENT_DATE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_barber_name TEXT;
  v_is_owner BOOLEAN := FALSE;
  v_method TEXT;
  v_start_time TIME;
  v_end_time TIME;
  v_booking_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_barber_id IS NULL THEN
    RAISE EXCEPTION 'Barber ID is required' USING ERRCODE = '22023';
  END IF;

  SELECT
    b.name,
    (b.user_id = auth.uid())
  INTO v_barber_name, v_is_owner
  FROM public.barbers AS b
  WHERE b.id = p_barber_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Barber not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT COALESCE(v_is_owner, FALSE) AND NOT public.is_booking_staff() THEN
    RAISE EXCEPTION 'Not authorized to record walk-in transaction for this barber' USING ERRCODE = '42501';
  END IF;

  IF p_service_name IS NULL OR BTRIM(p_service_name) = '' THEN
    RAISE EXCEPTION 'Service name is required' USING ERRCODE = '22023';
  END IF;

  IF p_total_price IS NULL OR p_total_price <= 0 THEN
    RAISE EXCEPTION 'Total price must be greater than zero' USING ERRCODE = '22023';
  END IF;

  v_method := UPPER(BTRIM(COALESCE(p_payment_method, 'CASH')));
  IF v_method NOT IN ('CASH', 'QRIS') THEN
    RAISE EXCEPTION 'Payment method must be CASH or QRIS' USING ERRCODE = '22023';
  END IF;

  v_start_time := LOCALTIME(0);
  IF v_start_time >= TIME '23:25:00' THEN
    v_start_time := TIME '23:25:00';
  END IF;
  v_end_time := v_start_time + INTERVAL '30 minutes';

  INSERT INTO public.bookings (
    customer_id,
    customer_name,
    customer_phone,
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
    service_price,
    shipping_fee,
    booking_mode,
    booking_source
  )
  VALUES (
    NULL,
    COALESCE(NULLIF(BTRIM(p_customer_name), ''), 'Pelanggan Walk-In'),
    '-',
    p_barber_id,
    COALESCE(NULLIF(BTRIM(p_capster_name), ''), v_barber_name, 'Barbershop'),
    p_capster_id,
    NULLIF(BTRIM(p_capster_name), ''),
    p_service_id,
    BTRIM(p_service_name),
    COALESCE(p_booking_date, CURRENT_DATE),
    v_start_time,
    v_end_time,
    CASE WHEN v_method = 'QRIS' THEN 'PENDING_PAYMENT' ELSE 'COMPLETED' END,
    v_method,
    CASE WHEN v_method = 'QRIS' THEN 'UNPAID' ELSE 'PAID' END,
    ROUND(p_total_price),
    ROUND(p_total_price),
    0,
    'studio',
    'WALK_IN'
  )
  RETURNING id INTO v_booking_id;

  RETURN v_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_barber_walkin_transaction(
  UUID, TEXT, NUMERIC, TEXT, TEXT, UUID, TEXT, UUID, DATE
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_barber_walkin_transaction(
  UUID, TEXT, NUMERIC, TEXT, TEXT, UUID, TEXT, UUID, DATE
) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
