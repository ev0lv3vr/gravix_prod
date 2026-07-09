"""Regression tests for bugs found during the full-codebase audit.

Each test pins a specific defect that was fixed so it cannot silently regress.
"""

import json
from unittest.mock import MagicMock, patch

import pytest


# ---------------------------------------------------------------------------
# stripe_service — subscription status handling & plan resolution
# ---------------------------------------------------------------------------

class TestStripeSubscriptionStatus:
    def test_is_paid_status_grants_only_paid_states(self):
        from services import stripe_service as s

        assert s._is_paid_status("active") is True
        assert s._is_paid_status("trialing") is True
        assert s._is_paid_status("past_due") is True
        # An unpaid/incomplete/cancelled subscription must NOT grant paid access.
        assert s._is_paid_status("incomplete") is False
        assert s._is_paid_status("incomplete_expired") is False
        assert s._is_paid_status("canceled") is False
        assert s._is_paid_status("unpaid") is False
        assert s._is_paid_status(None) is False

    def test_plan_for_price_id_distinguishes_team_from_pro(self):
        from services import stripe_service as s
        from config import settings

        assert s._plan_for_price_id(settings.stripe_price_id_pro) == "pro"
        assert s._plan_for_price_id(settings.stripe_price_id_team) == "team"
        assert s._plan_for_price_id("price_unknown") == "pro"

    def test_incomplete_subscription_created_does_not_upgrade(self):
        """A subscription.created with status 'incomplete' (failed initial
        payment) must leave the user on the free plan."""
        from services import stripe_service as s
        from config import settings

        db = MagicMock()
        db.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [
            {"id": "user-1"}
        ]
        update_chain = db.table.return_value.update.return_value.eq.return_value

        event = {
            "type": "customer.subscription.created",
            "data": {
                "object": {
                    "customer": "cus_1",
                    "status": "incomplete",
                    "items": {"data": [{"price": {"id": settings.stripe_price_id_pro}}]},
                }
            },
        }

        with patch("services.stripe_service.get_supabase", return_value=db), patch(
            "services.stripe_service.stripe.Webhook.construct_event", return_value=event
        ):
            s.handle_webhook(b"{}", "sig")

        # The plan write must be "free", not "pro".
        written = db.table.return_value.update.call_args[0][0]
        assert written == {"plan": "free"}

    def test_trialing_subscription_update_keeps_paid_plan(self):
        """A trialing subscription must not be downgraded to free."""
        from services import stripe_service as s
        from config import settings

        db = MagicMock()
        db.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [
            {"id": "user-1"}
        ]

        event = {
            "type": "customer.subscription.updated",
            "data": {
                "object": {
                    "customer": "cus_1",
                    "status": "trialing",
                    "items": {"data": [{"price": {"id": settings.stripe_price_id_team}}]},
                }
            },
        }

        with patch("services.stripe_service.get_supabase", return_value=db), patch(
            "services.stripe_service.stripe.Webhook.construct_event", return_value=event
        ):
            s.handle_webhook(b"{}", "sig")

        written = db.table.return_value.update.call_args[0][0]
        assert written == {"plan": "team"}


# ---------------------------------------------------------------------------
# notification_service — preference column mapping
# ---------------------------------------------------------------------------

class TestNotificationPrefMapping:
    def test_event_pref_uses_api_column_names(self):
        from services.notification_service import _event_pref_enabled

        # These column names are what the API/router actually persist.
        assert _event_pref_enabled({"status_changes": False}, "status_changed") is False
        assert _event_pref_enabled({"status_changes": True}, "status_changed") is True
        assert _event_pref_enabled({"new_comments": False}, "new_comment") is False
        assert _event_pref_enabled({"new_comments": False}, "mention") is False
        # Unknown types default to enabled.
        assert _event_pref_enabled({}, "some_other_event") is True


# ---------------------------------------------------------------------------
# report_service / pdf_generator — None-valued confidence & owner
# ---------------------------------------------------------------------------

class TestReportNullSafety:
    def test_generic_8d_html_survives_null_owner_and_confidence(self):
        from services.report_service import _generate_generic_8d_html

        investigation = {
            "investigation_number": "GQ-2026-0001",
            "title": "Test",
            "root_causes": [{"cause": "adhesion", "confidence": None}],
        }
        actions = [{"description": "fix", "owner_user_id": None, "status": None}]

        # Must not raise TypeError on None[:8] / None.upper() / format(None).
        html = _generate_generic_8d_html(investigation, actions)
        assert "GQ-2026-0001" in html

    def test_analysis_pdf_sections_survive_null_confidence(self):
        from services.pdf_generator import generate_analysis_pdf

        analysis = {
            "id": "a1",
            "material_category": "epoxy",
            "root_causes": [{"cause": "x", "confidence": None, "explanation": "y"}],
        }
        # Should produce bytes, not raise on None * 100.
        out = generate_analysis_pdf(analysis, is_free=True)
        assert isinstance(out, (bytes, bytearray))


# ---------------------------------------------------------------------------
# knowledge_aggregator — Counter must be module-level
# ---------------------------------------------------------------------------

def test_counter_is_module_level():
    import services.knowledge_aggregator as ka

    # The Counter symbol must be importable at module scope so the
    # industry-only aggregation branch does not raise NameError.
    assert ka.Counter is not None


# ---------------------------------------------------------------------------
# ai_engine — malformed markdown fence must not crash the request
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_truncated_json_fence_falls_back_to_raw_text():
    from services import ai_engine

    truncated = '```json\n{"root_causes": [ "incomplete'  # no closing fence
    fake_response = MagicMock()
    fake_response.status_code = 200
    fake_response.raise_for_status.return_value = None
    fake_response.json.return_value = {
        "content": [{"type": "text", "text": truncated}],
        "usage": {"input_tokens": 1, "output_tokens": 1},
    }

    async def fake_to_thread(fn, *args, **kwargs):
        return fake_response

    with patch("services.ai_engine.asyncio.to_thread", side_effect=fake_to_thread), patch(
        "database.get_supabase", return_value=MagicMock()
    ):
        result = await ai_engine._call_claude("sys", "user")

    # Must degrade gracefully to raw_text rather than raising JSONDecodeError.
    assert "raw_text" in result
    assert result["raw_text"] == truncated
