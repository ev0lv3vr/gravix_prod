-- Migration 017: Track follow-up email sends on failure_analyses.
--
-- send_pending_followups() selected analyses in a 6–8 day window with no
-- feedback, but had no record of whether a follow-up was already sent. The
-- same analysis fell inside the window on multiple consecutive daily cron runs,
-- so users received duplicate "How did it turn out?" emails. Record the send
-- timestamp and skip analyses that already have one.

ALTER TABLE public.failure_analyses
  ADD COLUMN IF NOT EXISTS followup_sent_at timestamptz;
