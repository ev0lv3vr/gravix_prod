"""Display and privacy checks for the data passed to the PDF renderer."""

from copy import deepcopy
from unittest.mock import MagicMock, patch

import pytest

from services.report_service import _quantity, generate_8d_pdf


@pytest.mark.parametrize("template", ["generic_8d", "ford_global_8d", "vw_8d", "as9100_capa"])
async def test_export_uses_names_only_for_confirmed_members(template):
    investigation = {
        "id": "record-id", "user_id": "lead-internal-id", "created_by": "lead-internal-id",
        "investigation_number": "QA-001", "title": "Sample <A> & B",
        "customer_oem": None, "product_part_number": "  ", "where_in_process": None,
        "defect_quantity": None, "team_lead_user_id": "lead-internal-id",
        "champion_user_id": None, "approver_user_id": "unrelated-internal-id",
        "closed_at": None, "root_causes": [{"cause": "A & B", "explanation": None}],
    }
    actions = [{"discipline": "D3", "description": "Check <sample>",
                "owner_user_id": "owner-internal-id", "status": None, "due_date": None}]
    original = deepcopy((investigation, actions))
    db = MagicMock()
    tables = {t: MagicMock() for t in ("investigations", "investigation_actions",
                                      "investigation_members", "users")}
    db.table.side_effect = tables.__getitem__
    tables["investigations"].select().eq().execute().data = [investigation]
    tables["investigation_actions"].select().eq().order().execute().data = actions
    tables["investigation_members"].select().eq().execute().data = [{"user_id": "owner-internal-id"}]
    tables["users"].select().in_().execute().data = [
        {"id": "lead-internal-id", "name": "A & B"},
        {"id": "owner-internal-id", "name": "Name <X>"},
    ]
    with patch("services.report_service.get_supabase", return_value=db), \
         patch("services.report_service.HTML") as renderer:
        renderer.return_value.write_pdf.return_value = b"pdf"
        assert await generate_8d_pdf("record-id", template) == b"pdf"
    html = renderer.call_args.kwargs["string"]
    assert "None" not in html and "N/A units" not in html
    assert "internal-id" not in html
    assert "Sample &lt;A&gt; &amp; B" in html and "Name &lt;X&gt;" in html
    if template in ("generic_8d", "ford_global_8d", "vw_8d"):
        assert "Assigned (name unavailable)" in html and "Unassigned" in html
    tables["investigation_members"].select.return_value.eq.assert_called_with(
        "investigation_id", "record-id")
    tables["users"].select.assert_called_with("id,name")
    tables["users"].select.return_value.in_.assert_called_with(
        "id", ["lead-internal-id", "owner-internal-id"])
    assert (investigation, actions) == original


def test_quantity_distinguishes_missing_from_zero():
    assert [_quantity(n) for n in (None, 0, 1, 5)] == ["N/A", "0 units", "1 unit", "5 units"]
