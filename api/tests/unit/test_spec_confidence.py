"""Scores in the response, stored record and history must describe the same result."""

from unittest.mock import AsyncMock, MagicMock

import pytest

from routers import specify
from schemas.specify import SpecRequestCreate
from services.ai_engine import valid_confidence


@pytest.mark.parametrize("value", [None, -0.1, 1.1, float("nan"), True, "0.95"])
def test_confidence_is_absent_for_invalid_values(value):
    assert valid_confidence(value) is None


@pytest.mark.asyncio
@pytest.mark.parametrize("score, plan, visible", [
    (0.77, "pro", 0.77), (0, "pro", 0), (None, "pro", None), (0.7, "free", None),
])
async def test_spec_score_is_stored_and_respects_the_plan(monkeypatch, score, plan, visible):
    db = MagicMock()
    monkeypatch.setattr(specify, "get_supabase", lambda: db)
    monkeypatch.setattr(specify, "can_use_spec", lambda _: True)
    monkeypatch.setattr(specify, "increment_spec_usage", MagicMock())
    monkeypatch.setattr(specify, "find_matching_products", AsyncMock(return_value=[]))
    result = {"recommended_spec": {"title": "Fixture"}, "knowledge_evidence_count": 12}
    if score is not None:
        result["confidence_score"] = score
    monkeypatch.setattr(specify, "generate_spec", AsyncMock(return_value=result))
    data = SpecRequestCreate(material_category="adhesive", substrate_a="Steel", substrate_b="ABS")
    user = {"plan": plan, "id": "fixture"}
    report = await specify.create_spec(data, user)
    assert report.status == "completed"
    assert report.confidence_score == visible
    table = db.table.return_value
    stored = table.update.call_args.args[0]
    assert stored["confidence_score"] == score
    assert stored["knowledge_evidence_count"] == 12

    row = {**table.insert.call_args.args[0], **stored}
    table.select.return_value.eq.return_value.eq.return_value.execute.return_value.data = [row]
    table.select.return_value.eq.return_value.order.return_value.limit.return_value.execute.return_value.data = [row]
    assert (await specify.get_spec(report.id, user)).confidence_score == visible
    assert (await specify.list_specs(user))[0].confidence_score == visible
