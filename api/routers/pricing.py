"""Public Stripe prices for the self-service plans."""

import logging

from fastapi import APIRouter, Response

from services.stripe_service import checkout_prices, monthly_cents

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/pricing", tags=["pricing"])


@router.get("/plans")
def get_public_plan_pricing(response: Response) -> dict:
    """A price and its checkout ID come from the same Stripe lookup."""
    response.headers["Cache-Control"] = "public, max-age=60"
    plans = {"free": {"monthly": 0}, "enterprise": {"monthly": None}}
    for plan, price_id in checkout_prices().items():
        try:
            cents = monthly_cents(price_id)
        except Exception:
            logger.warning("Stripe pricing unavailable for %s", plan, exc_info=True)
            cents = None
        plans[plan] = (
            {"monthly": cents / 100, "price_id": price_id}
            if cents is not None else {"monthly": None}
        )
    return {"source": "stripe", "currency": "usd", "plans": plans}
