-- Migration 016: Allow 'paused' status on investigation_sessions.
--
-- routers/guided.py pauses a guided session (status='paused') and auto-resumes
-- it on the next message, but the original CHECK constraint (migration 011) only
-- allowed active/completed/abandoned, so every pause failed with a check
-- violation (500) and the resume path was dead code.

ALTER TABLE public.investigation_sessions
  DROP CONSTRAINT IF EXISTS investigation_sessions_status_check;

ALTER TABLE public.investigation_sessions
  ADD CONSTRAINT investigation_sessions_status_check
  CHECK (status IN ('active', 'paused', 'completed', 'abandoned'));
