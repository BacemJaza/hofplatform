CREATE TABLE public.public_submission_rate_limits (
  request_scope text NOT NULL CHECK (
    request_scope IN ('contact', 'order', 'pre_order', 'promo')
  ),
  client_hash text NOT NULL CHECK (client_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_scope, client_hash)
);

CREATE INDEX public_submission_rate_limits_updated_at_idx
  ON public.public_submission_rate_limits (updated_at);

ALTER TABLE public.public_submission_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.public_submission_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_public_submission_attempt(
  p_client_hash text,
  p_scope text
)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_limit integer;
  v_window_seconds integer := 900;
  v_window_started_at timestamptz;
  v_request_count integer;
BEGIN
  IF p_client_hash IS NULL OR p_client_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid client hash';
  END IF;

  CASE p_scope
    WHEN 'contact' THEN v_limit := 5;
    WHEN 'order' THEN v_limit := 6;
    WHEN 'pre_order' THEN v_limit := 6;
    WHEN 'promo' THEN v_limit := 20;
    ELSE RAISE EXCEPTION 'Invalid public submission scope';
  END CASE;

  WITH expired AS (
    SELECT request_scope, client_hash
    FROM public.public_submission_rate_limits
    WHERE updated_at < now() - interval '1 day'
    ORDER BY updated_at
    LIMIT 100
    FOR UPDATE SKIP LOCKED
  )
  DELETE FROM public.public_submission_rate_limits AS limits
  USING expired
  WHERE limits.request_scope = expired.request_scope
    AND limits.client_hash = expired.client_hash;

  INSERT INTO public.public_submission_rate_limits AS existing (
    request_scope,
    client_hash,
    window_started_at,
    request_count,
    updated_at
  )
  VALUES (p_scope, p_client_hash, now(), 1, now())
  ON CONFLICT (request_scope, client_hash) DO UPDATE
  SET window_started_at = CASE
        WHEN existing.window_started_at <= now() - make_interval(secs => v_window_seconds)
          THEN now()
        ELSE existing.window_started_at
      END,
      request_count = CASE
        WHEN existing.window_started_at <= now() - make_interval(secs => v_window_seconds)
          THEN 1
        ELSE existing.request_count + 1
      END,
      updated_at = now()
  RETURNING window_started_at, request_count
  INTO v_window_started_at, v_request_count;

  allowed := v_request_count <= v_limit;
  retry_after_seconds := greatest(
    0,
    ceil(
      extract(
        epoch FROM (
          v_window_started_at + make_interval(secs => v_window_seconds) - now()
        )
      )
    )::integer
  );
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_public_submission_attempt(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_public_submission_attempt(text, text)
  TO service_role;

DROP POLICY IF EXISTS "Anyone can submit contact form" ON public.contact_messages;
DROP POLICY IF EXISTS "Authenticated users can read messages" ON public.contact_messages;
DROP POLICY IF EXISTS "Anyone can place an order" ON public.orders;
