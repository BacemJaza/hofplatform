CREATE OR REPLACE FUNCTION public.create_order_with_discount(
  p_order jsonb,
  p_discount_id uuid,
  p_subtotal numeric,
  p_delivery_fee numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  discount_row public.discounts%ROWTYPE;
  eligible_subtotal numeric(10, 2);
  applied_amount numeric(10, 2);
  applied_percent numeric(5, 2);
  inserted_order_id uuid;
  customer_email text;
  customer_phone text;
BEGIN
  SELECT * INTO discount_row
  FROM public.discounts
  WHERE id = p_discount_id
  FOR UPDATE;

  IF NOT FOUND
    OR NOT discount_row.is_active
    OR (discount_row.starts_at IS NOT NULL AND discount_row.starts_at > now())
    OR (discount_row.expires_at IS NOT NULL AND discount_row.expires_at <= now())
    OR (discount_row.usage_limit IS NOT NULL AND discount_row.usage_count >= discount_row.usage_limit)
  THEN
    RAISE EXCEPTION 'This promo code is no longer available.';
  END IF;

  customer_email := lower(btrim(p_order->>'email'));
  customer_phone := regexp_replace(coalesce(p_order->>'phone', ''), '[^0-9+]', '', 'g');

  IF discount_row.max_uses_per_customer IS NOT NULL AND (
    SELECT count(*)
    FROM public.orders o
    WHERE lower(btrim(o.promo_code)) = lower(discount_row.code)
      AND (
        lower(btrim(o.email)) = customer_email
        OR regexp_replace(coalesce(o.phone, ''), '[^0-9+]', '', 'g') = customer_phone
      )
  ) >= discount_row.max_uses_per_customer THEN
    RAISE EXCEPTION 'This promo code has reached its limit for this customer.';
  END IF;

  SELECT coalesce(sum((item->>'line_total_tnd')::numeric), 0)
  INTO eligible_subtotal
  FROM jsonb_array_elements(p_order->'items') AS item
  WHERE NOT EXISTS (
    SELECT 1 FROM public.discount_products dp WHERE dp.discount_id = discount_row.id
  )
  OR EXISTS (
    SELECT 1
    FROM public.discount_products dp
    JOIN public.products p ON p.id = dp.product_id
    WHERE dp.discount_id = discount_row.id
      AND p.slug = item->>'slug'
  );

  IF eligible_subtotal <= 0 THEN
    RAISE EXCEPTION 'This promo code does not apply to the products in your cart.';
  END IF;

  IF discount_row.discount_type = 'percentage' THEN
    applied_percent := discount_row.discount_value;
    applied_amount := round(eligible_subtotal * discount_row.discount_value / 100, 2);
  ELSE
    applied_percent := NULL;
    applied_amount := least(discount_row.discount_value, eligible_subtotal);
  END IF;

  INSERT INTO public.orders (
    order_ref, customer_name, email, phone, city, address, notes, items,
    total, delivery_fee, promo_code, discount_percent, discount_amount, currency, status
  ) VALUES (
    p_order->>'order_ref',
    p_order->>'customer_name',
    p_order->>'email',
    p_order->>'phone',
    p_order->>'city',
    p_order->>'address',
    nullif(p_order->>'notes', ''),
    p_order->'items',
    p_subtotal - applied_amount + p_delivery_fee,
    p_delivery_fee,
    discount_row.code,
    applied_percent,
    applied_amount,
    coalesce(p_order->>'currency', 'TND'),
    coalesce(p_order->>'status', 'pending')
  )
  RETURNING id INTO inserted_order_id;

  UPDATE public.discounts
  SET usage_count = usage_count + 1
  WHERE id = discount_row.id;

  RETURN jsonb_build_object(
    'id', inserted_order_id,
    'total', p_subtotal - applied_amount + p_delivery_fee,
    'discount_amount', applied_amount,
    'discount_percent', applied_percent,
    'promo_code', discount_row.code
  );
END;
$$;
