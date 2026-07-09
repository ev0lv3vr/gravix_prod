-- Migration 015: Align notification_preferences columns with the API contract.
--
-- Migration 007 created notification_preferences with columns
-- investigation_status_changed / comment_reply / comment_mention, but the API
-- schema (schemas/notifications.py), router (routers/notifications.py), and
-- frontend all read/write status_changes / new_comments / team_member_added.
-- Writing those non-existent columns made GET/PUT /v1/notifications/preferences
-- return 500 (PGRST204), and the notification service could not honor opt-outs.
--
-- Add the columns the application actually uses. Existing columns are left in
-- place for backward compatibility.

ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS status_changes boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS new_comments boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS team_member_added boolean DEFAULT true;

-- Backfill from the original columns where they exist so pre-existing rows keep
-- their previously-intended preferences.
UPDATE public.notification_preferences
SET
  status_changes = COALESCE(status_changes, investigation_status_changed, true),
  new_comments = COALESCE(new_comments, comment_reply, true),
  team_member_added = COALESCE(team_member_added, true);
