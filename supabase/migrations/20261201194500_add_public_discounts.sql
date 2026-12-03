ALTER TABLE public.discounts
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS discounts_single_public_idx
  ON public.discounts ((true))
  WHERE is_public = true;
