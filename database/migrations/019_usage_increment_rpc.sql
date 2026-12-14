-- Migration 019: Atomic usage counters.
--
-- increment_analysis_usage / increment_spec_usage did a non-atomic
-- SELECT-then-UPDATE with an absolute value, so concurrent requests dropped
-- increments and free users could exceed monthly limits. Provide atomic
-- server-side increments the API can call via RPC.

CREATE OR REPLACE FUNCTION public.increment_analysis_usage(p_user_id uuid)
RETURNS void
LANGUAGE sql
AS $$
  UPDATE public.users
  SET analyses_this_month = COALESCE(analyses_this_month, 0) + 1
  WHERE id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.increment_spec_usage(p_user_id uuid)
RETURNS void
LANGUAGE sql
AS $$
  UPDATE public.users
  SET specs_this_month = COALESCE(specs_this_month, 0) + 1
  WHERE id = p_user_id;
$$;
