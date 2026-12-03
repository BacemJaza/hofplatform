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
    WHERE COALESCE(value->>'is_pre_order', 'false') <> 'true'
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
