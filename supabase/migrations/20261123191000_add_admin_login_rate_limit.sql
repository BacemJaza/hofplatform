CREATE TABLE public.admin_login_attempts (
  client_hash text PRIMARY KEY CHECK (client_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  attempt_count integer NOT NULL CHECK (attempt_count > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX admin_login_attempts_updated_at_idx
  ON public.admin_login_attempts (updated_at);

ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.consume_admin_login_attempt(p_client_hash text)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window_started_at timestamptz;
  v_attempt_count integer;
BEGIN
  IF p_client_hash IS NULL OR p_client_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid client hash';
  END IF;

  DELETE FROM public.admin_login_attempts
  WHERE updated_at < now() - interval '1 day';

  INSERT INTO public.admin_login_attempts AS existing (
    client_hash,
    window_started_at,
    attempt_count,
    updated_at
  )
  VALUES (p_client_hash, now(), 1, now())
  ON CONFLICT (client_hash) DO UPDATE
  SET window_started_at = CASE
        WHEN existing.window_started_at <= now() - interval '15 minutes' THEN now()
        ELSE existing.window_started_at
      END,
      attempt_count = CASE
        WHEN existing.window_started_at <= now() - interval '15 minutes' THEN 1
        ELSE existing.attempt_count + 1
      END,
      updated_at = now()
  RETURNING window_started_at, attempt_count
  INTO v_window_started_at, v_attempt_count;

  allowed := v_attempt_count <= 5;
  retry_after_seconds := greatest(
    0,
    ceil(extract(epoch FROM (v_window_started_at + interval '15 minutes' - now())))::integer
  );
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_admin_login_attempts(p_client_hash text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.admin_login_attempts
  WHERE client_hash = p_client_hash;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_admin_login_attempt(text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clear_admin_login_attempts(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_admin_login_attempt(text)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.clear_admin_login_attempts(text)
  TO service_role;
