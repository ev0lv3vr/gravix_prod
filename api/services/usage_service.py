"""Monthly usage tracking and plan limit enforcement."""

import logging
from datetime import datetime, timezone
from dateutil.relativedelta import relativedelta

from config import settings
from database import get_supabase

logger = logging.getLogger(__name__)


def _get_reset_date() -> str:
    """Get the first of next month as reset date."""
    now = datetime.now(timezone.utc)
    next_month = now + relativedelta(months=1)
    return next_month.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()


def check_and_reset_usage(user: dict) -> dict:
    """Check if usage counters need to be reset (monthly). Returns updated user."""
    if user.get("holdout_test"):
        return user

    now = datetime.now(timezone.utc)

    analyses_reset = user.get("analyses_reset_date")
    needs_reset = False

    if analyses_reset:
        try:
            reset_dt = datetime.fromisoformat(analyses_reset.replace("Z", "+00:00"))
            if now >= reset_dt:
                needs_reset = True
        except (ValueError, TypeError):
            needs_reset = True
    else:
        needs_reset = True

    if needs_reset:
        reset_date = _get_reset_date()
        update_data = {
            "analyses_this_month": 0,
            "specs_this_month": 0,
            "analyses_reset_date": reset_date,
            "specs_reset_date": reset_date,
        }
        try:
            db = get_supabase()
            db.table("users").update(update_data).eq("id", user["id"]).execute()
            user.update(update_data)
        except Exception as e:
            logger.warning("Usage counter reset failed for user %s: %s", user.get("id"), e)

    return user


def _is_admin(user: dict) -> bool:
    """Check if the user has admin role (unlimited access)."""
    return user.get("role") == "admin"


def can_use_analysis(user: dict) -> bool:
    """Check if the user can run another analysis."""
    if _is_admin(user):
        return True
    user = check_and_reset_usage(user)
    plan = user.get("plan", "free")
    limit = settings.plan_limits.get(plan, settings.plan_limits["free"])["analyses"]
    used = user.get("analyses_this_month", 0)
    return used < limit


def can_use_spec(user: dict) -> bool:
    """Check if the user can run another spec."""
    if _is_admin(user):
        return True
    user = check_and_reset_usage(user)
    plan = user.get("plan", "free")
    limit = settings.plan_limits.get(plan, settings.plan_limits["free"])["specs"]
    used = user.get("specs_this_month", 0)
    return used < limit


def _increment_usage(user_id: str, rpc_name: str, column: str):
    """Atomically increment a monthly usage counter.

    Uses a server-side RPC (migration 019) so concurrent requests can't drop
    increments via a read-modify-write race. Falls back to the non-atomic path
    only if the RPC is unavailable (e.g. migration not yet applied).
    """
    db = get_supabase()
    try:
        db.rpc(rpc_name, {"p_user_id": user_id}).execute()
        return
    except Exception as e:
        logger.warning("Atomic %s failed for user %s, falling back: %s", rpc_name, user_id, e)

    try:
        user = db.table("users").select(column).eq("id", user_id).execute()
        if user.data:
            current = user.data[0].get(column, 0) or 0
            db.table("users").update({column: current + 1}).eq("id", user_id).execute()
    except Exception as e:
        logger.warning("%s increment failed for user %s: %s", column, user_id, e)


def increment_analysis_usage(user_id: str):
    """Increment the analysis counter for a user."""
    if user_id.startswith("holdout-"):
        return
    _increment_usage(user_id, "increment_analysis_usage", "analyses_this_month")


def increment_spec_usage(user_id: str):
    """Increment the spec counter for a user."""
    if user_id.startswith("holdout-"):
        return
    _increment_usage(user_id, "increment_spec_usage", "specs_this_month")


def get_usage(user: dict) -> dict:
    """Get current usage stats for a user."""
    user = check_and_reset_usage(user)
    plan = user.get("plan", "free")
    limits = settings.plan_limits.get(plan, settings.plan_limits["free"])

    # Admins get unlimited access but return their actual plan
    if _is_admin(user):
        return {
            "analyses_used": user.get("analyses_this_month", 0),
            "analyses_limit": 999999,
            "specs_used": user.get("specs_this_month", 0),
            "specs_limit": 999999,
            "plan": user.get("plan", "free"),
            "reset_date": user.get("analyses_reset_date"),
        }

    return {
        "analyses_used": user.get("analyses_this_month", 0),
        "analyses_limit": limits["analyses"],
        "specs_used": user.get("specs_this_month", 0),
        "specs_limit": limits["specs"],
        "plan": plan,
        "reset_date": user.get("analyses_reset_date"),
    }
