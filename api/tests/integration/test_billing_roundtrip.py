"""Local billing rehearsal using the real Stripe signature parser and API routes."""

import hashlib
import hmac
import json
import time
from unittest.mock import MagicMock, patch

import pytest
import stripe
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient

from config import settings
from dependencies import get_current_user
from routers import billing, pricing


def signed_event(kind, obj):
    event = {"id": "evt_local", "object": "event", "type": kind, "data": {"object": obj}}
    payload = json.dumps(event).encode()
    timestamp = str(int(time.time()))
    mac = hmac.new(settings.stripe_webhook_secret.encode(), timestamp.encode() + b"." + payload, hashlib.sha256)
    return {"content": payload, "headers": {"stripe-signature": f"t={timestamp},v1={mac.hexdigest()}"}}


@pytest.mark.asyncio
@pytest.mark.parametrize(("key", "entitlement"), [("pro", "pro"), ("quality", "team")])
async def test_checkout_and_signed_webhook_lifecycle(key, entitlement, monkeypatch):
    monkeypatch.setattr(settings, "stripe_webhook_secret", "whsec_local_only")
    monkeypatch.setattr(settings, "stripe_price_id_quality", "price_quality")
    user = {"id": "local-user", "stripe_customer_id": "cus_local", "plan": "free"}
    db = MagicMock()
    users = db.table.return_value
    users.select.return_value.eq.return_value.execute.return_value.data = [user]
    app = FastAPI()
    app.include_router(billing.router)
    app.include_router(pricing.router)
    app.dependency_overrides[get_current_user] = lambda: user

    def quote(pid):
        return {"id": pid, "unit_amount": 12345, "active": True, "currency": "usd",
                "billing_scheme": "per_unit", "recurring": {
                    "interval": "month", "interval_count": 1, "usage_type": "licensed"}}

    with patch("services.stripe_service.get_supabase", return_value=db), \
         patch.object(stripe.Price, "retrieve", side_effect=quote), \
         patch.object(stripe.checkout.Session, "create") as checkout, \
         patch.object(stripe.Subscription, "retrieve") as subscription:
        checkout.return_value.url = "https://checkout.stripe.test/local"
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            plans = (await client.get("/api/pricing/plans")).json()["plans"]
            assert plans[key]["monthly"] == 123.45
            price_id = plans[key]["price_id"]
            assert (await client.post("/billing/checkout", json={})).status_code == 422
            assert (await client.post("/billing/checkout", json={"price_id": "unknown"})).status_code == 400
            checkout.assert_not_called()

            session = await client.post("/billing/checkout", json={"price_id": price_id})
            assert session.json()["checkout_url"] == checkout.return_value.url
            assert checkout.call_args.kwargs["line_items"] == [{"price": price_id, "quantity": 1}]
            assert checkout.call_args.kwargs["customer"] == "cus_local"
            users.update.assert_not_called()

            purchase = {"object": "checkout.session", "customer": "cus_local", "subscription": "sub_local"}
            body = signed_event("checkout.session.completed", purchase)
            invalid = {**body, "content": body["content"] + b" "}
            assert (await client.post("/billing/webhook", **invalid)).status_code == 400
            users.update.assert_not_called()
            subscription.assert_not_called()

            sub = {"object": "subscription", "id": "sub_local", "customer": "cus_local",
                   "items": {"data": [{"price": {"id": price_id}}]}, "status": "active"}
            subscription.return_value = stripe.Subscription.construct_from(sub, "test")
            assert (await client.post("/billing/webhook", **body)).status_code == 200
            users.update.assert_called_once_with({"plan": entitlement})
            user["plan"] = entitlement
            assert (await client.post("/billing/checkout", json={"price_id": price_id})).status_code == 400
            checkout.assert_called_once()

            for kind, state, plan in [
                ("updated", "active", entitlement), ("deleted", "canceled", "free")
            ]:
                update = signed_event("customer.subscription." + kind, dict(sub, status=state))
                users.update.reset_mock()
                assert (await client.post("/billing/webhook", **update)).status_code == 200
                users.update.assert_called_once_with({"plan": plan})
