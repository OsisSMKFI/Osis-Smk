-- Neon Data API compatibility for the existing Supabase/PostgREST query layer.
-- Run against the Neon database after deploying the JWKS/token routes.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
END
$$;

-- The Data API connects as authenticator. Neon-provisioned `authenticated`
-- is already a member; the custom anon/service roles are attached here.
GRANT anon, service_role TO authenticator;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

-- The short-lived service_role JWT is issued only by this app's server.
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS service_role_all ON public.%I', t);
    EXECUTE format('CREATE POLICY service_role_all ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t);
  END LOOP;
END
$$;

-- Browser pages only need these intentionally public content tables.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sekbid', 'members', 'posts', 'events', 'gallery', 'announcements',
    'polls', 'poll_options', 'page_content', 'comments', 'content_views', 'content_likes'
  ] LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', t);
      EXECUTE format('DROP POLICY IF EXISTS public_read ON public.%I', t);
      EXECUTE format('CREATE POLICY public_read ON public.%I FOR SELECT TO anon, authenticated USING (true)', t);
    END IF;
  END LOOP;
END
$$;

-- Allow the existing public forms to submit only their expected records.
DO $$
BEGIN
  IF to_regclass('public.error_logs') IS NOT NULL THEN
    GRANT INSERT ON public.error_logs TO anon, authenticated;
    DROP POLICY IF EXISTS public_insert ON public.error_logs;
    CREATE POLICY public_insert ON public.error_logs FOR INSERT TO anon, authenticated WITH CHECK (true);
  END IF;
  IF to_regclass('public.comments') IS NOT NULL THEN
    GRANT INSERT ON public.comments TO anon, authenticated;
    DROP POLICY IF EXISTS public_comment_insert ON public.comments;
    CREATE POLICY public_comment_insert ON public.comments FOR INSERT TO anon, authenticated WITH CHECK (true);
  END IF;
  IF to_regclass('public.content_views') IS NOT NULL THEN
    GRANT INSERT ON public.content_views TO anon, authenticated;
    DROP POLICY IF EXISTS public_view_insert ON public.content_views;
    CREATE POLICY public_view_insert ON public.content_views FOR INSERT TO anon, authenticated WITH CHECK (true);
  END IF;
END
$$;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- Admin browser screens use the Data API too. This SECURITY DEFINER function
-- reads the role without recursive RLS evaluation on public.users.
CREATE OR REPLACE FUNCTION public.neon_current_user_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND lower(coalesce(role, '')) IN ('super_admin', 'admin')
  )
$$;

REVOKE ALL ON FUNCTION public.neon_current_user_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.neon_current_user_is_admin() TO authenticated;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO authenticated;
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY IF EXISTS neon_admin_all ON public.%I', t);
    EXECUTE format('CREATE POLICY neon_admin_all ON public.%I FOR ALL TO authenticated USING (public.neon_current_user_is_admin()) WITH CHECK (public.neon_current_user_is_admin())', t);
  END LOOP;
END
$$;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
