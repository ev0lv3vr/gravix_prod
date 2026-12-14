"""Authenticated investigation reads with isolated rows and the actual plan gate."""
from types import SimpleNamespace
from unittest.mock import MagicMock

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from routers import investigations as api


@pytest.fixture
def records(monkeypatch):
    user = {"id": "owner", "plan": "team"}
    app = FastAPI()
    app.include_router(api.router)
    app.dependency_overrides[api.get_current_user] = lambda: user
    now = "2026-12-13T00:00:00Z"
    tables = {
        "investigations": [{"id": "a", "user_id": "owner", "team_lead_user_id": "lead",
                            "champion_user_id": None, "approver_user_id": None}],
        "investigation_members": [{"id": "m1", "user_id": "lead", "role": "Lead", "investigation_id": "a"},
                                  {"id": "m2", "user_id": "outsider", "role": "Lead", "investigation_id": "b"}],
        "users": [{"id": "lead", "name": "Fixture Lead", "email": "private@example.invalid"},
                  {"id": "outsider", "name": "Unrelated"}],
        "investigation_signatures": [dict(id="s", investigation_id="a", user_id="lead", discipline="D1",
                                           signature_hash="fixture", signed_at=now), {"investigation_id": "b"}],
        "investigation_audit_log": [dict(id="log", investigation_id="a", event_type="opened",
                                          created_at=now, diff_data={"private": "hidden"}), {"investigation_id": "b"}],
    }
    db = MagicMock()

    def table(name):
        rows = tables[name].copy()
        query = MagicMock()

        def narrow(field, values):
            rows[:] = [row for row in rows if row[field] in values]
            return query

        query.eq.side_effect = lambda field, value: narrow(field, [value])
        query.in_.side_effect = narrow
        query.select.return_value = query.order.return_value = query.limit.return_value = query
        query.execute.return_value = SimpleNamespace(data=rows)
        return query

    db.table.side_effect = table
    monkeypatch.setattr(api, "get_supabase", lambda: db)
    with TestClient(app) as client:
        yield client, user, db, tables


@pytest.mark.parametrize("path", ["team", "signatures", "audit"])
def test_record_reads_check_subscription_and_membership(records, path):
    client, user, db, _ = records
    route = f"/v1/investigations/a/{path}"
    user["plan"] = "free"
    assert client.get(route).status_code == 403
    db.table.assert_not_called()
    user.update(id="outsider", plan="team")
    assert client.get(route).status_code == 403
    assert [c.args[0] for c in db.table.call_args_list] == ["investigations", "investigation_members"]
    assert client.get(route.replace("/a/", "/missing/")).status_code == 404


def test_real_rows_are_scoped_and_empty_records_stay_empty(records):
    client, _, _, tables = records
    root = "/v1/investigations/a/"
    team = client.get(root + "team").json()
    assert team == [{"user_id": "lead", "role": "Lead", "display_name": "Fixture Lead"},
                    {"user_id": "owner", "role": "Owner", "display_name": None}]
    for path, table in (("audit", "investigation_audit_log"), ("signatures", "investigation_signatures")):
        result = client.get(root + path).json()
        assert len(result) == 1 and result[0]["investigation_id"] == "a"
        assert "diff_data" not in result[0]
        tables[table].clear()
        assert client.get(root + path).json() == []
