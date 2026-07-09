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


def _plan_for_price_id(price_id: str) -> str:
    """Map a Stripe price ID to an internal plan name."""
    if price_id == settings.stripe_price_id_pro:
        return "pro"
    if price_id == settings.stripe_price_id_team:
        return "team"
    return "pro"  # Default paid plan for unrecognized price IDs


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
    # Use provided price_id or default to pro
    if not price_id:
        price_id = settings.stripe_price_id_pro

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

    session = stripe.billing_portal.Session.create(
        customer=customer_id,
        return_url=f"{settings.frontend_url}/settings",
    )
    return session.url


def handle_webhook(payload: bytes, sig_header: str) -> dict:
    """Handle Stripe webhook events."""
    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, settings.stripe_webhook_secret
        )
    except stripe.error.SignatureVerificationError:
        raise ValueError("Invalid webhook signature")

    event_type = event["type"]
    data = event["data"]["object"]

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
    elif event_type == "invoice.payment_succeeded":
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

    # If there's a subscription, retrieve it and sync the plan
    if subscription_id:
        try:
            sub = stripe.Subscription.retrieve(subscription_id)
            status = sub.get("status") if isinstance(sub, dict) else getattr(sub, "status", None)
            _handle_subscription_change(db, sub, active=_is_paid_status(status))
            return
        except Exception as e:
            logger.warning(f"Failed to retrieve subscription {subscription_id}: {e}")

    # Fallback: look up user and set the plan implied by the purchased price.
    # A completed checkout means payment succeeded, so grant the paid plan; use
    # the line-item price to distinguish pro/team rather than assuming pro.
    result = db.table("users").select("id").eq("stripe_customer_id", customer_id).execute()
    if not result.data:
        logger.warning(f"checkout.session.completed: no user for customer {customer_id}")
        return

    plan = "pro"
    line_items = (session.get("line_items") or {}).get("data") or []
    if line_items:
        price_id = (line_items[0].get("price") or {}).get("id", "")
        plan = _plan_for_price_id(price_id)

    user_id = result.data[0]["id"]
    db.table("users").update({"plan": plan}).eq("id", user_id).execute()
    logger.info(f"Checkout fallback: set user {user_id} to plan: {plan}")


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

    # Determine plan from price ID
    plan = "free"
    if active:
        items = subscription.get("items", {}).get("data", [])
        if items:
            price_id = items[0].get("price", {}).get("id", "")
            plan = _plan_for_price_id(price_id)

    db.table("users").update({"plan": plan}).eq("id", user_id).execute()
    logger.info(f"Updated user {user_id} to plan: {plan}")
