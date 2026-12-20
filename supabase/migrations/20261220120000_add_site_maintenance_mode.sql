ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS maintenance_mode boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.site_settings.maintenance_mode IS
  'When true, the public storefront displays the maintenance notice.';
