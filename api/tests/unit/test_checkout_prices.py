"""No live Stripe calls. Pin both price identity and subscription handling."""
from unittest.mock import MagicMock, patch

import pytest
import stripe
from fastapi import Response

from config import settings
from routers.pricing import get_public_plan_pricing
from services import stripe_service as billing


def price(price_id, **changes):
    return stripe.Price.construct_from({
        "id": price_id, "active": True, "currency": "usd", "unit_amount": 19949,
        "recurring": {"interval": "month", "interval_count": 1, "usage_type": "licensed"},
        "billing_scheme": "per_unit", **changes,
    }, "test")


@pytest.mark.parametrize("invalid", [None, "", "price_unknown"])
def test_unavailable_price_never_creates_customer_or_checkout(invalid):
    with patch.object(stripe.Customer, "create") as customer, patch.object(stripe.checkout.Session, "create") as checkout:
        with pytest.raises(ValueError):
            billing.create_checkout_session({"id": "user"}, price_id=invalid)
        customer.assert_not_called()
        checkout.assert_not_called()


@pytest.mark.parametrize("changes", [
    {"currency": "eur"}, {"active": False}, {"unit_amount": None},
    {"recurring": {"interval": "year"}}, {"billing_scheme": "tiered"},
])
def test_unusable_price_is_hidden_and_rejected(changes):
    key = settings.stripe_price_id_pro
    with patch.object(stripe.Price, "retrieve", side_effect=lambda pid: price(pid, **changes)):
        assert get_public_plan_pricing(Response())["plans"]["pro"] == {"monthly": None}
        with pytest.raises(ValueError):
            billing.create_checkout_session({}, price_id=key)


def test_quality_price_round_trip_and_legacy_mapping(monkeypatch):
    monkeypatch.setattr(settings, "stripe_price_id_quality", "price_quality")
    with patch.object(stripe.Price, "retrieve", side_effect=price), patch.object(stripe.checkout.Session, "create") as checkout:
        shown = get_public_plan_pricing(Response())["plans"]["quality"]
        assert shown == {"monthly": 199.49, "price_id": "price_quality"}
        billing.create_checkout_session({"id": "user", "stripe_customer_id": "cus_1"}, price_id=shown["price_id"])
        assert checkout.call_args.kwargs["line_items"] == [{"price": "price_quality", "quantity": 1}]
        assert billing._plan_for_price_id(shown["price_id"]) == "team"
        assert billing._plan_for_price_id(settings.stripe_price_id_team) == "team"


def test_unavailable_plan_does_not_hide_other_prices():
    def retrieve(pid):
        if pid == settings.stripe_price_id_pro:
            raise RuntimeError("temporary failure")
        return price(pid)
    with patch.object(stripe.Price, "retrieve", side_effect=retrieve):
        plans = get_public_plan_pricing(Response())["plans"]
        assert plans["pro"] == {"monthly": None}
        assert plans["quality"]["monthly"] == 199.49


def test_missing_or_ambiguous_subscription_cannot_grant_pro(monkeypatch):
    monkeypatch.setattr(settings, "stripe_price_id_quality", settings.stripe_price_id_pro)
    assert billing._plan_for_price_id(settings.stripe_price_id_pro) is None
    db = MagicMock()
    billing._handle_checkout_completed(db, {"customer": "cus_1"})
    billing._handle_subscription_change(db, {"customer": "cus_1"}, active=True)
    db.table.return_value.update.assert_not_called()


def test_stripe_sdk_webhook_with_real_object_shapes():
    sub = stripe.Subscription.construct_from({
        "customer": "cus_1", "status": "active",
        "items": {"data": [{"price": {"id": settings.stripe_price_id_team}}]},
    }, "test")
    db = MagicMock()
    db.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [{"id": "user"}]
    event = {"type": "customer.subscription.updated", "data": {"object": sub}}
    with patch.object(stripe.Webhook, "construct_event", return_value=event), patch.object(billing, "get_supabase", return_value=db):
        billing.handle_webhook(b"{}", "sig")
    db.table.return_value.update.assert_called_once_with({"plan": "team"})
