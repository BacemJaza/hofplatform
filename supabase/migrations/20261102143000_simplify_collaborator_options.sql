ALTER TABLE public.collaborators
  DROP CONSTRAINT IF EXISTS collaborators_status_check,
  DROP CONSTRAINT IF EXISTS collaborators_platform_check,
  DROP CONSTRAINT IF EXISTS collaborators_type_check;

UPDATE public.collaborators
SET status = CASE status
  WHEN 'awaiting_response' THEN 'contacted'
  WHEN 'negotiating' THEN 'interested'
  WHEN 'accepted' THEN 'interested'
  WHEN 'active' THEN 'interested'
  WHEN 'completed' THEN 'interested'
  WHEN 'rejected' THEN 'not_interested'
  WHEN 'cancelled' THEN 'not_interested'
  ELSE status
END;

UPDATE public.collaborators
SET platform = 'other'
WHERE platform IN ('linkedin', 'x');

UPDATE public.collaborators
SET collaboration_type = 'other'
WHERE collaboration_type = 'affiliate';

ALTER TABLE public.collaborators
  ADD CONSTRAINT collaborators_status_check
    CHECK (status IN ('to_contact', 'contacted', 'interested', 'not_interested')),
  ADD CONSTRAINT collaborators_platform_check
    CHECK (platform IN ('instagram', 'tiktok', 'youtube', 'facebook', 'other')),
  ADD CONSTRAINT collaborators_type_check
    CHECK (
      collaboration_type IN (
        'gifted_product', 'paid_promotion', 'product_exchange', 'sponsorship', 'other'
      )
    );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'collaborators'
      AND column_name = 'agreed_compensation'
  ) AND NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'collaborators'
      AND column_name = 'budget_tnd'
  ) THEN
    ALTER TABLE public.collaborators
      RENAME COLUMN agreed_compensation TO budget_tnd;
  END IF;
END;
$$;
