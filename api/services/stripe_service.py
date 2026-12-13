"""Stripe billing integration."""

import logging

import stripe

from config import settings
from database import get_supabase

logger = logging.getLogger(__name__)

stripe.api_key = settings.stripe_secret_key

# Subscription statuses that entitle a user to their paid plan.
# Excludes 'incomplete'/'incomplete_expired' (initial payment never succeeded)
# and 'canceled'/'unpaid'/'paused' (access should be revoked).
_PAID_STATUSES = frozenset({"active", "trialing", "past_due"})


def _is_paid_status(status: str | None) -> bool:
    """Return True if the subscription status should grant paid access."""
    return status in _PAID_STATUSES


def _stripe_dict(value) -> dict:
    # stripe-python 17 objects no longer expose dict.get().
    return value if isinstance(value, dict) else value.to_dict()


def _billing_livemode() -> bool:
    """Only production may use live billing. Refuse mismatched server keys."""
    live = settings.environment.strip().lower() in {"prod", "production"}
    prefixes = ("sk_live_", "rk_live_") if live else ("sk_test_", "rk_test_")
    if not settings.stripe_secret_key.startswith(prefixes):
        raise ValueError("Stripe credentials do not match the application environment")
    return live


def _plan_for_price_id(price_id: str | None) -> str | None:
    """Never infer a paid plan from missing, unknown or conflicting IDs."""
    if not price_id:
        return None
    matches = {
        plan for plan, configured in (
            ("pro", settings.stripe_price_id_pro),
            ("team", settings.stripe_price_id_team),
            ("team", settings.stripe_price_id_quality),
            ("enterprise", settings.stripe_price_id_enterprise),
        ) if configured == price_id
    }
    return matches.pop() if len(matches) == 1 else None


def checkout_prices() -> dict[str, str]:
    """Current self-service prices. Historical Team IDs remain valid in webhooks."""
    quality = settings.stripe_price_id_quality
    return {
        "pro": settings.stripe_price_id_pro,
        "quality": quality if quality != settings.stripe_price_id_team else "",
    }


def monthly_cents(price_id: str) -> int | None:
    """Only advertise active, fixed, single-month USD prices."""
    if not settings.stripe_secret_key or not _plan_for_price_id(price_id):
        return None
    live = _billing_livemode()
    price = _stripe_dict(stripe.Price.retrieve(price_id))
    recurring = price.get("recurring") or {}
    amount = price.get("unit_amount")
    if (
        price.get("id") != price_id or not price.get("active")
        or price.get("livemode") is not live
        or price.get("currency") != "usd" or price.get("billing_scheme") != "per_unit"
        or recurring.get("interval") != "month" or recurring.get("interval_count") != 1
        or recurring.get("usage_type") != "licensed" or price.get("transform_quantity")
        or not isinstance(amount, int) or amount <= 0
    ):
        return None
    return amount


def cancel_active_subscriptions(user: dict) -> list[str]:
    """Cancel any active Stripe subscriptions for a user.

    Returns a list of cancelled subscription IDs.

    Best-effort: if Stripe isn't configured or the user has no customer,
    returns an empty list.
    """

    if not settings.stripe_secret_key:
        return []

    customer_id = user.get("stripe_customer_id")
    if not customer_id:
        return []

    cancelled: list[str] = []

    _billing_livemode()
    subs = stripe.Subscription.list(customer=customer_id, status="all", limit=20)
    for sub in subs.data or []:
        status = (sub.get("status") if isinstance(sub, dict) else getattr(sub, "status", None))
        sub_id = (sub.get("id") if isinstance(sub, dict) else getattr(sub, "id", None))
        if not sub_id:
            continue

        # Cancel only active-ish subscriptions
        if status in ("active", "trialing", "past_due", "unpaid"):
            stripe.Subscription.delete(sub_id)
            cancelled.append(sub_id)

    return cancelled


def create_checkout_session(
    user: dict,
    price_id: str | None = None,
    success_url: str | None = None,
    cancel_url: str | None = None,
    quantity: int = 1,
) -> str:
    """Create a Stripe checkout session. Returns the checkout URL."""
    if not price_id or price_id not in checkout_prices().values() or monthly_cents(price_id) is None:
        raise ValueError("Selected price is unavailable. Refresh pricing and try again.")

    if (user.get("plan") or "free").lower() != "free":
        raise ValueError("Manage your existing subscription through the billing portal.")

    # Get or create Stripe customer
    customer_id = user.get("stripe_customer_id")
    if not customer_id:
        customer = stripe.Customer.create(
            email=user.get("email", ""),
            metadata={"user_id": user["id"]},
        )
        customer_id = customer.id
        # Store customer ID
        db = get_supabase()
        db.table("users").update(
            {"stripe_customer_id": customer_id}
        ).eq("id", user["id"]).execute()

    frontend_url = settings.frontend_url
    session = stripe.checkout.Session.create(
        customer=customer_id,
        mode="subscription",
        line_items=[{"price": price_id, "quantity": max(1, int(quantity))}],
        success_url=success_url or f"{frontend_url}/dashboard?checkout=success",
        cancel_url=cancel_url or f"{frontend_url}/pricing?checkout=cancel",
        metadata={"user_id": user["id"]},
    )

    return session.url


def create_portal_session(user: dict) -> str:
    """Create a Stripe billing portal session. Returns the portal URL."""
    customer_id = user.get("stripe_customer_id")
    if not customer_id:
        raise ValueError("User has no Stripe customer ID")

    _billing_livemode()
    session = stripe.billing_portal.Session.create(
        customer=customer_id,
        return_url=f"{settings.frontend_url}/settings",
    )
    return session.url


def handle_webhook(payload: bytes, sig_header: str) -> dict:
    """Handle Stripe webhook events."""
    if not settings.stripe_webhook_secret or not sig_header:
        raise ValueError("Webhook signature required")
    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, settings.stripe_webhook_secret
        )
    except stripe.error.SignatureVerificationError:
        raise ValueError("Invalid webhook signature")

    # A valid signature identifies the endpoint. Check the event's mode
    # separately, before any database access or subscription lookup.
    if _stripe_dict(event).get("livemode") is not _billing_livemode():
        raise ValueError("Stripe event mode does not match the application environment")

    event_type = event["type"]
    data = _stripe_dict(event["data"]["object"])

    logger.info(f"Stripe webhook: {event_type}")

    db = get_supabase()

    if event_type == "checkout.session.completed":
        _handle_checkout_completed(db, data)
    elif event_type == "customer.subscription.created":
        status = data.get("status")
        _handle_subscription_change(db, data, active=_is_paid_status(status))
    elif event_type == "customer.subscription.updated":
        status = data.get("status")
        _handle_subscription_change(db, data, active=_is_paid_status(status))
    elif event_type == "customer.subscription.deleted":
        _handle_subscription_change(db, data, active=False)
    elif event_type in {"invoice.paid", "invoice.payment_succeeded"}:
        logger.info(f"Payment succeeded for customer {data.get('customer')}")
    elif event_type == "invoice.payment_failed":
        logger.warning(f"Payment failed for customer {data.get('customer')}")
        # Could downgrade user or send notification

    return {"status": "ok", "event_type": event_type}


def _handle_checkout_completed(db, session: dict):
    """Handle checkout.session.completed — ensures plan is updated immediately.

    This fires before subscription events in some Stripe flows, so we eagerly
    update the user's plan based on the subscription created by the checkout.
    """
    customer_id = session.get("customer")
    subscription_id = session.get("subscription")

    if not customer_id:
        logger.warning("checkout.session.completed without customer ID")
        return

    logger.info(f"Checkout completed: customer={customer_id}, subscription={subscription_id}")

    # Checkout completion alone does not confirm a paid subscription. Let
    # retrieval errors reach the webhook endpoint so Stripe can retry.
    if subscription_id:
        sub = _stripe_dict(stripe.Subscription.retrieve(subscription_id))
        if sub.get("customer") != customer_id:
            raise ValueError("Subscription customer mismatch")
        _handle_subscription_change(db, sub, active=_is_paid_status(sub.get("status")))


def _handle_subscription_change(db, subscription: dict, active: bool):
    """Update user plan based on subscription status."""
    customer_id = subscription.get("customer")
    if not customer_id:
        return

    # Find user by stripe customer ID
    result = db.table("users").select("id").eq("stripe_customer_id", customer_id).execute()
    if not result.data:
        logger.warning(f"No user found for Stripe customer {customer_id}")
        return

    user_id = result.data[0]["id"]

    items = (subscription.get("items") or {}).get("data") or []
    plans = {_plan_for_price_id((item.get("price") or {}).get("id")) for item in items}
    plans.discard(None)
    if len(plans) != 1:
        logger.warning("Missing or ambiguous subscription plan, skipping entitlement update")
        return
    plan = plans.pop() if active else "free"

    db.table("users").update({"plan": plan}).eq("id", user_id).execute()
    logger.info(f"Updated user {user_id} to plan: {plan}")
