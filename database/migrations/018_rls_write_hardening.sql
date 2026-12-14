-- Migration 018: Harden overly-permissive RLS write policies.
--
-- Several tables granted INSERT/UPDATE to any authenticated user with
-- `WITH CHECK (true)` / `USING (true)`. All legitimate writes go through the
-- API using the Supabase service-role key, which bypasses RLS entirely, so
-- these authenticated-role write policies only exist as an attack surface for
-- anyone holding the public anon key + a user JWT (vandalizing shared tables,
-- forging notifications, or forging audit-log entries).
--
-- Remove the shared-table write policies (service role still writes; SELECT
-- policies are unchanged) and bind the notifications / audit-log inserts to the
-- acting user so a self-service insert cannot target or impersonate others.

-- Globally-shared tables: writes are service-role only.
DROP POLICY IF EXISTS "Authenticated users can insert product_specifications" ON public.product_specifications;
DROP POLICY IF EXISTS "Authenticated users can update product_specifications" ON public.product_specifications;

DROP POLICY IF EXISTS "Authenticated users can insert visual_analysis_results" ON public.visual_analysis_results;

DROP POLICY IF EXISTS "Authenticated users can insert pattern_alerts" ON public.pattern_alerts;
DROP POLICY IF EXISTS "Authenticated users can update pattern_alerts" ON public.pattern_alerts;

-- notifications: a user may only ever insert a notification addressed to
-- themselves (system fan-out to other users happens via the service role).
DROP POLICY IF EXISTS notifications_insert_service ON public.notifications;
DROP POLICY IF EXISTS notifications_insert_self ON public.notifications;
CREATE POLICY notifications_insert_self
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Prevent forged audit actors and keep a repeated migration safe.
DROP POLICY IF EXISTS investigation_audit_log_insert_authenticated ON public.investigation_audit_log;
DROP POLICY IF EXISTS investigation_audit_log_insert_actor ON public.investigation_audit_log;
CREATE POLICY investigation_audit_log_insert_actor
  ON public.investigation_audit_log FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = actor_user_id);
