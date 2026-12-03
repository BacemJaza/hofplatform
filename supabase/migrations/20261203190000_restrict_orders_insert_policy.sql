-- Orders are created through trusted server-side functions using the service role.
-- Prevent direct inserts from anon and authenticated clients.
DROP POLICY IF EXISTS "Anyone can place an order" ON public.orders;
