CREATE TABLE public.collaborators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 160),
  username text,
  profile_image_url text,
  email text,
  phone text,
  country text,
  platform text NOT NULL DEFAULT 'other',
  profile_url text,
  category text NOT NULL DEFAULT 'other',
  status text NOT NULL DEFAULT 'to_contact',
  first_contacted_at date,
  last_contact_at date,
  next_follow_up_at date,
  collaboration_type text NOT NULL DEFAULT 'other',
  description text,
  internal_notes text,
  deliverables text[] NOT NULL DEFAULT '{}',
  budget_tnd numeric(10, 2) CHECK (budget_tnd IS NULL OR budget_tnd >= 0),
  start_date date,
  end_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT collaborators_platform_check CHECK (
    platform IN ('instagram', 'tiktok', 'youtube', 'facebook', 'other')
  ),
  CONSTRAINT collaborators_category_check CHECK (
    category IN ('influencer', 'content_creator', 'brand_ambassador', 'photographer', 'brand', 'other')
  ),
  CONSTRAINT collaborators_status_check CHECK (
    status IN (
      'to_contact', 'contacted', 'interested', 'not_interested'
    )
  ),
  CONSTRAINT collaborators_type_check CHECK (
    collaboration_type IN ('gifted_product', 'paid_promotion', 'product_exchange', 'sponsorship', 'other')
  ),
  CONSTRAINT collaborators_date_range_check CHECK (
    start_date IS NULL OR end_date IS NULL OR end_date >= start_date
  )
);

CREATE INDEX collaborators_status_idx ON public.collaborators (status);
CREATE INDEX collaborators_platform_idx ON public.collaborators (platform);
CREATE INDEX collaborators_category_idx ON public.collaborators (category);
CREATE INDEX collaborators_follow_up_idx ON public.collaborators (next_follow_up_at)
  WHERE next_follow_up_at IS NOT NULL;
CREATE INDEX collaborators_created_at_idx ON public.collaborators (created_at DESC);
CREATE INDEX collaborators_last_contact_idx ON public.collaborators (last_contact_at DESC);

CREATE OR REPLACE FUNCTION public.set_collaborators_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_collaborators_updated_at
  BEFORE UPDATE ON public.collaborators
  FOR EACH ROW
  EXECUTE FUNCTION public.set_collaborators_updated_at();

CREATE TABLE public.collaborator_products (
  collaborator_id uuid NOT NULL REFERENCES public.collaborators(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (collaborator_id, product_id)
);

CREATE INDEX collaborator_products_product_idx ON public.collaborator_products (product_id);

CREATE TABLE public.collaborator_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collaborator_id uuid REFERENCES public.collaborators(id) ON DELETE SET NULL,
  collaborator_name text NOT NULL,
  activity_type text NOT NULL DEFAULT 'note',
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  description text,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT collaborator_activities_type_check CHECK (
    activity_type IN ('contact', 'follow_up', 'response', 'status_change', 'product', 'promo_code', 'agreement', 'note', 'other')
  )
);

CREATE OR REPLACE FUNCTION public.set_collaborator_activity_name()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.collaborator_id IS NOT NULL THEN
    SELECT full_name INTO NEW.collaborator_name
    FROM public.collaborators
    WHERE id = NEW.collaborator_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Collaborator not found.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_collaborator_activity_name
  BEFORE INSERT ON public.collaborator_activities
  FOR EACH ROW
  EXECUTE FUNCTION public.set_collaborator_activity_name();

CREATE INDEX collaborator_activities_timeline_idx
  ON public.collaborator_activities (collaborator_id, occurred_at DESC);

ALTER TABLE public.collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collaborator_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collaborator_activities ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.discounts
  ADD COLUMN discount_type text NOT NULL DEFAULT 'percentage',
  ADD COLUMN discount_value numeric(10, 2),
  ADD COLUMN starts_at timestamptz,
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN usage_limit integer CHECK (usage_limit IS NULL OR usage_limit > 0),
  ADD COLUMN max_uses_per_customer integer CHECK (
    max_uses_per_customer IS NULL OR max_uses_per_customer > 0
  ),
  ADD COLUMN collaborator_id uuid REFERENCES public.collaborators(id) ON DELETE SET NULL;

UPDATE public.discounts
SET discount_value = discount_percent;

ALTER TABLE public.discounts
  ALTER COLUMN discount_value SET NOT NULL,
  DROP CONSTRAINT IF EXISTS discounts_discount_percent_check,
  ADD CONSTRAINT discounts_discount_percent_check
    CHECK (discount_percent >= 0 AND discount_percent <= 100),
  ADD CONSTRAINT discounts_discount_type_check
    CHECK (discount_type IN ('percentage', 'fixed')),
  ADD CONSTRAINT discounts_discount_value_check
    CHECK (
      (discount_type = 'percentage' AND discount_value > 0 AND discount_value <= 100)
      OR (discount_type = 'fixed' AND discount_value > 0)
    ),
  ADD CONSTRAINT discounts_date_range_check
    CHECK (starts_at IS NULL OR expires_at IS NULL OR expires_at > starts_at);

CREATE INDEX discounts_collaborator_idx ON public.discounts (collaborator_id)
  WHERE collaborator_id IS NOT NULL;

CREATE TABLE public.discount_products (
  discount_id uuid NOT NULL REFERENCES public.discounts(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (discount_id, product_id)
);

CREATE INDEX discount_products_product_idx ON public.discount_products (product_id);
ALTER TABLE public.discount_products ENABLE ROW LEVEL SECURITY;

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
    applied_amount := round(eligible_subtotal * discount_row.discount_value / 100);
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

REVOKE ALL ON FUNCTION public.create_order_with_discount(jsonb, uuid, numeric, numeric)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order_with_discount(jsonb, uuid, numeric, numeric)
  TO service_role;

REVOKE ALL ON FUNCTION public.increment_discount_usage(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_discount_usage(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.set_collaborator_products(
  p_collaborator_id uuid,
  p_product_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.collaborators WHERE id = p_collaborator_id) THEN
    RAISE EXCEPTION 'Collaborator not found.';
  END IF;

  DELETE FROM public.collaborator_products
  WHERE collaborator_id = p_collaborator_id;

  INSERT INTO public.collaborator_products (collaborator_id, product_id)
  SELECT p_collaborator_id, product_id
  FROM (SELECT DISTINCT unnest(coalesce(p_product_ids, '{}'::uuid[])) AS product_id) selected;
END;
$$;

REVOKE ALL ON FUNCTION public.set_collaborator_products(uuid, uuid[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_collaborator_products(uuid, uuid[])
  TO service_role;

CREATE OR REPLACE FUNCTION public.set_discount_products(
  p_discount_id uuid,
  p_product_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.discounts WHERE id = p_discount_id) THEN
    RAISE EXCEPTION 'Discount not found.';
  END IF;

  DELETE FROM public.discount_products
  WHERE discount_id = p_discount_id;

  INSERT INTO public.discount_products (discount_id, product_id)
  SELECT p_discount_id, product_id
  FROM (SELECT DISTINCT unnest(coalesce(p_product_ids, '{}'::uuid[])) AS product_id) selected;
END;
$$;

REVOKE ALL ON FUNCTION public.set_discount_products(uuid, uuid[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_discount_products(uuid, uuid[])
  TO service_role;
