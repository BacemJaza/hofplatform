ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS scheduled_activation_at timestamptz;

CREATE OR REPLACE FUNCTION public.activate_scheduled_products()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH activated AS (
    UPDATE public.products
    SET status = 'active',
        is_active = true,
        scheduled_activation_at = NULL
    WHERE status = 'coming_soon'
      AND scheduled_activation_at <= now()
    RETURNING 1
  )
  SELECT count(*)::integer FROM activated;
$$;

REVOKE ALL ON FUNCTION public.activate_scheduled_products() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_scheduled_products() TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'activate-scheduled-products';

SELECT cron.schedule(
  'activate-scheduled-products',
  '* * * * *',
  'SELECT public.activate_scheduled_products()'
);
