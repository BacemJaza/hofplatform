ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS quantity integer;

UPDATE public.products
SET quantity = 9999
WHERE quantity IS NULL;

ALTER TABLE public.products
  ALTER COLUMN quantity SET NOT NULL,
  ALTER COLUMN quantity SET DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_quantity_nonneg'
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_quantity_nonneg CHECK (quantity >= 0);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.decrease_product_stock(p_slug text, p_qty integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_qty IS NULL OR p_qty <= 0 THEN
    RAISE EXCEPTION 'decrease_product_stock: quantity must be a positive integer';
  END IF;

  UPDATE public.products
  SET quantity = quantity - p_qty,
      updated_at = now()
  WHERE slug = p_slug
    AND quantity >= p_qty;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'decrease_product_stock: insufficient stock or unknown product %', p_slug;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.decrease_product_stock(text, integer)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.orders_decrease_stock_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item_slug text;
  item_qty integer;
BEGIN
  FOR item_slug, item_qty IN
    SELECT value->>'slug', sum((value->>'qty')::integer)::integer
    FROM jsonb_array_elements(NEW.items) AS t(value)
    GROUP BY value->>'slug'
    ORDER BY value->>'slug'
  LOOP
    IF item_slug IS NULL OR btrim(item_slug) = '' THEN
      RAISE EXCEPTION 'orders_decrease_stock_trigger: item missing slug';
    END IF;

    PERFORM public.decrease_product_stock(item_slug, item_qty);
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.orders_decrease_stock_trigger()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_decrease_stock ON public.orders;

CREATE TRIGGER orders_decrease_stock
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_decrease_stock_trigger();
