-- Allow CONFIRMED -> IN_SERVICE transition when Barber Admin clicks "Mulai Cukur"
BEGIN;

CREATE OR REPLACE FUNCTION public.update_booking_tracking_status(
  p_booking_id UUID,
  p_new_status TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_allowed BOOLEAN;
  v_barber_owner BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.barbers
    WHERE id = v_booking.barber_id
      AND user_id = auth.uid()
  )
  INTO v_barber_owner;

  IF NOT public.is_booking_staff() AND NOT v_barber_owner THEN
    RAISE EXCEPTION 'Not authorized to update booking status' USING ERRCODE = '42501';
  END IF;

  IF p_new_status IS NULL THEN
    RAISE EXCEPTION 'Booking status is required' USING ERRCODE = '22023';
  END IF;

  v_allowed := CASE v_booking.booking_status
    WHEN 'PENDING_PAYMENT' THEN p_new_status IN ('CONFIRMED', 'CANCELLED', 'EXPIRED')
    WHEN 'PENDING_CONFIRMATION' THEN p_new_status IN ('CONFIRMED', 'CANCELLED', 'EXPIRED')
    WHEN 'CONFIRMED' THEN p_new_status IN ('IN_SERVICE', 'COMPLETED', 'CANCELLED')
    WHEN 'WAITING' THEN p_new_status IN ('IN_SERVICE', 'COMPLETED', 'CANCELLED')
    WHEN 'ARRIVED' THEN p_new_status IN ('IN_SERVICE', 'COMPLETED', 'CANCELLED')
    WHEN 'IN_SERVICE' THEN p_new_status IN ('COMPLETED', 'CANCELLED')
    ELSE FALSE
  END;

  IF v_allowed IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Invalid booking status transition' USING ERRCODE = '22023';
  END IF;

  IF v_booking.booking_status IN ('PENDING_PAYMENT', 'PENDING_CONFIRMATION')
    AND p_new_status = 'CONFIRMED'
    AND v_booking.payment_method = 'QRIS'
    AND v_booking.payment_status IS DISTINCT FROM 'PAID' THEN
    RAISE EXCEPTION 'QRIS payment must be verified before confirmation' USING ERRCODE = '42501';
  END IF;

  PERFORM SET_CONFIG(
    'app.booking_status_note',
    COALESCE(NULLIF(BTRIM(p_notes), ''), ''),
    TRUE
  );

  UPDATE public.bookings
  SET booking_status = p_new_status
  WHERE id = p_booking_id;

  RETURN p_new_status;
END;
$$;

REVOKE ALL ON FUNCTION public.update_booking_tracking_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_booking_tracking_status(UUID, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
