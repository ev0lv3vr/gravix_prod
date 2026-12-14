-- Run only on an empty, disposable PostgreSQL database with psql -X -f release.sql.
-- No real user records or Supabase project required.
\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql
  AS $$SELECT '00000000-0000-0000-0000-000000000001'::uuid$$;

CREATE TABLE public.notification_preferences (
  id int primary key, investigation_status_changed boolean default true,
  comment_reply boolean default true
);
INSERT INTO public.notification_preferences VALUES (1, false, true), (2, true, false);
CREATE TABLE public.investigation_sessions (status text check (status in ('active','completed','abandoned')));
INSERT INTO public.investigation_sessions VALUES ('active'), ('completed'), ('abandoned');
CREATE TABLE public.failure_analyses (id int primary key);
INSERT INTO public.failure_analyses VALUES (1);
CREATE TABLE public.product_specifications (id int);
CREATE TABLE public.visual_analysis_results (id int);
CREATE TABLE public.pattern_alerts (id int);
CREATE TABLE public.notifications (user_id uuid);
CREATE TABLE public.investigation_audit_log (actor_user_id uuid);
CREATE POLICY notifications_insert_service ON public.notifications FOR INSERT WITH CHECK (true);
CREATE POLICY investigation_audit_log_insert_authenticated ON public.investigation_audit_log FOR INSERT WITH CHECK (true);
CREATE TABLE public.users (id uuid primary key, analyses_this_month int, specs_this_month int);
INSERT INTO public.users VALUES (auth.uid(), NULL, 2), (gen_random_uuid(), 0, 0);

\ir ../migrations/015_notification_preferences_align.sql
\ir ../migrations/016_investigation_sessions_paused_status.sql
\ir ../migrations/017_failure_analyses_followup_sent.sql
\ir ../migrations/018_rls_write_hardening.sql
\ir ../migrations/019_usage_increment_rpc.sql

DO $$
BEGIN
  ASSERT (SELECT NOT status_changes AND new_comments FROM notification_preferences WHERE id = 1);
  ASSERT (SELECT status_changes AND NOT new_comments FROM notification_preferences WHERE id = 2);
  ASSERT (SELECT followup_sent_at IS NULL FROM failure_analyses WHERE id = 1);
END $$;
UPDATE notification_preferences SET new_comments = false, team_member_added = false WHERE id = 1;
INSERT INTO notification_preferences(id) VALUES (3);
INSERT INTO investigation_sessions VALUES ('paused');
UPDATE failure_analyses SET followup_sent_at = now();

-- Reapplying must preserve current settings and existing data.
\ir ../migrations/015_notification_preferences_align.sql
\ir ../migrations/016_investigation_sessions_paused_status.sql
\ir ../migrations/017_failure_analyses_followup_sent.sql
\ir ../migrations/018_rls_write_hardening.sql
\ir ../migrations/019_usage_increment_rpc.sql

SELECT increment_analysis_usage(auth.uid()), increment_spec_usage(auth.uid());
DO $$
BEGIN
  ASSERT (SELECT NOT status_changes AND NOT new_comments AND NOT team_member_added FROM notification_preferences WHERE id = 1);
  ASSERT (SELECT status_changes AND new_comments AND team_member_added FROM notification_preferences WHERE id = 3);
  ASSERT (SELECT count(*) = 4 FROM investigation_sessions);
  ASSERT (SELECT followup_sent_at IS NOT NULL FROM failure_analyses WHERE id = 1);
  ASSERT (SELECT analyses_this_month = 1 AND specs_this_month = 3 FROM users WHERE id = auth.uid());
  ASSERT (SELECT analyses_this_month = 0 AND specs_this_month = 0 FROM users WHERE id <> auth.uid());
  ASSERT (SELECT count(*) = 2 FROM pg_policies WHERE schemaname = 'public'
    AND policyname IN ('notifications_insert_self','investigation_audit_log_insert_actor')
    AND cmd = 'INSERT' AND with_check LIKE '%auth.uid()%');
  ASSERT NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
    AND policyname IN ('notifications_insert_service','investigation_audit_log_insert_authenticated'));
END $$;
ROLLBACK;
