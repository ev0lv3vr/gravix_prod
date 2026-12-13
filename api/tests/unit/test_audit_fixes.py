"""Regression tests for bugs found during the full-codebase audit.

Each test pins a specific defect that was fixed so it cannot silently regress.
"""

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# ---------------------------------------------------------------------------
# dependencies.get_optional_user — must forward (request, credentials)
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_optional_user_forwards_request_and_credentials():
    import dependencies
    from types import SimpleNamespace

    req = MagicMock()
    creds = SimpleNamespace(credentials="tok")
    with patch.object(dependencies, "get_current_user", new=AsyncMock(return_value={"id": "u"})) as gcu:
        result = await dependencies.get_optional_user(req, creds)

    assert result == {"id": "u"}
    gcu.assert_awaited_once_with(req, creds)


@pytest.mark.asyncio
async def test_get_optional_user_returns_none_without_credentials():
    import dependencies

    assert await dependencies.get_optional_user(MagicMock(), None) is None


# ---------------------------------------------------------------------------
# templates — DB columns mapped to API field names
# ---------------------------------------------------------------------------

def test_template_row_maps_to_api_fields():
    from routers.templates import _template_common

    row = {
        "id": "t1",
        "template_name": "Ford Global 8D",
        "template_type": "ford_global_8d",
        "template_config": {"description": "Ford spec", "oem_standard": "Ford"},
        "is_active": True,
    }
    mapped = _template_common(row)
    assert mapped["name"] == "Ford Global 8D"
    assert mapped["slug"] == "ford_global_8d"
    assert mapped["description"] == "Ford spec"
    assert mapped["oem_standard"] == "Ford"


# ---------------------------------------------------------------------------
# rate limiter — rules must key on real mounted paths
# ---------------------------------------------------------------------------

def test_rate_limit_rules_match_real_paths():
    from middleware.rate_limiter import RateLimitMiddleware

    rules = RateLimitMiddleware.RULES
    assert "/analyze" in rules
    assert "/specify" in rules
    assert "/api/auth/signin" in rules
    assert "/api/auth/signup" in rules
    # The old non-matching prefixes must be gone.
    assert "/v1/analyze" not in rules
    assert "/auth/login" not in rules


# ---------------------------------------------------------------------------
# products.update_product — admin only
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_update_product_requires_admin():
    from routers.admin import get_admin_user
    from fastapi import HTTPException

    # get_admin_user is the dependency now guarding update_product.
    with pytest.raises(HTTPException) as exc:
        await get_admin_user({"id": "u", "role": "user"})
    assert exc.value.status_code in (401, 403)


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
        assert s._plan_for_price_id("price_unknown") is None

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
            "livemode": False,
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
            "livemode": False,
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

    def test_spec_pdf_accepts_partial_rows_and_preserves_materials(self):
        from services.pdf_generator import generate_spec_pdf

        spec = {
            "substrate_a": "Steel & zinc", "substrate_b": "ABS <grade A>",
            "recommended_spec": {"title": "Epoxy", "chemistry": "Two-part"},
            "product_characteristics": None, "application_guidance": None,
            "warnings": None, "alternatives": [{"name": "Acrylic", "pros": None, "cons": None}],
        }
        with patch("weasyprint.HTML") as renderer:
            generate_spec_pdf(spec, is_free=False)
            html = renderer.call_args.kwargs["string"]
        assert "Steel &amp; zinc / ABS &lt;grade A&gt;" in html
        assert "Epoxy" in html and "Acrylic" in html
        assert "Surface Preparation" not in html and "None" not in html

    def test_spec_pdf_keeps_guidance_when_recommendation_is_null(self):
        from services.pdf_generator import generate_spec_pdf

        spec = {
            "recommended_spec": None, "alternatives": None,
            "application_guidance": {
                "surface_prep": "Clean and dry", "application_tips": None,
                "curing_notes": ["Observe cure time"], "mistakes_to_avoid": ["Excess pressure"],
            },
        }
        with patch("weasyprint.HTML") as renderer:
            generate_spec_pdf(spec)
            html = renderer.call_args.kwargs["string"]
        assert "<li>Clean and dry</li>" in html
        assert "<li>Observe cure time</li>" in html and "<li>Excess pressure</li>" in html
        assert "Application Tips" not in html and "None" not in html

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

# ---------------------------------------------------------------------------
# usage_service — increments must use the atomic RPC
# ---------------------------------------------------------------------------

def test_increment_analysis_usage_uses_atomic_rpc():
    from services import usage_service

    db = MagicMock()
    with patch("services.usage_service.get_supabase", return_value=db):
        usage_service.increment_analysis_usage("11111111-1111-1111-1111-111111111111")

    db.rpc.assert_called_once_with(
        "increment_analysis_usage",
        {"p_user_id": "11111111-1111-1111-1111-111111111111"},
    )
    # The atomic path must not fall back to the read-modify-write on success.
    db.table.assert_not_called()


def test_increment_falls_back_when_rpc_missing():
    from services import usage_service

    db = MagicMock()
    db.rpc.return_value.execute.side_effect = Exception("function does not exist")
    with patch("services.usage_service.get_supabase", return_value=db):
        usage_service.increment_spec_usage("22222222-2222-2222-2222-222222222222")

    # Falls back to the table read-modify-write path.
    db.table.assert_called_with("users")


# ---------------------------------------------------------------------------
# feedback_email — follow-ups must not be re-sent
# ---------------------------------------------------------------------------

class TestFollowupDedup:
    def _chain(self, data):
        chain = MagicMock()
        for m in ("select", "eq", "is_", "gte", "lte", "in_", "update"):
            getattr(chain, m).return_value = chain
        result = MagicMock()
        result.data = data
        chain.execute.return_value = result
        return chain

    @pytest.mark.asyncio
    async def test_pending_query_filters_already_sent_and_marks_sent(self):
        from services import feedback_email

        analyses_chain = self._chain(
            [{"id": "an-1", "user_id": "u-1", "material_category": "epoxy",
              "failure_mode": "delam", "substrate_a": "al", "substrate_b": "pp",
              "created_at": "2026-07-01T00:00:00+00:00"}]
        )
        feedback_chain = self._chain([])  # no existing feedback
        users_chain = self._chain([{"id": "u-1", "email": "user@example.com"}])
        update_chain = self._chain([{"id": "an-1"}])

        tables = {
            "failure_analyses": [analyses_chain, update_chain],
            "analysis_feedback": [feedback_chain],
            "users": [users_chain],
        }

        def table_side_effect(name):
            return tables[name].pop(0)

        db = MagicMock()
        db.table.side_effect = table_side_effect

        with patch("services.feedback_email.get_supabase", return_value=db), patch(
            "services.feedback_email.resend.Emails.send", return_value={"id": "email-1"}
        ):
            result = await feedback_email.send_pending_followups()

        # The eligibility query must exclude already-sent follow-ups.
        analyses_chain.is_.assert_called_with("followup_sent_at", "null")
        # After sending, the analysis must be marked so it isn't re-sent.
        marked = update_chain.update.call_args[0][0]
        assert "followup_sent_at" in marked
        assert result["sent"] == 1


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
