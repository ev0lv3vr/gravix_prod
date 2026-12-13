"""Model availability checks never submit user content to a provider."""
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

from config import settings
from dependencies import get_current_user
from main import app


@pytest.fixture
def admin(monkeypatch):
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: {"id": "fixture", "role": "admin"})
    monkeypatch.setattr(settings, "environment", "staging")
    monkeypatch.setattr(settings, "staging_ai_enabled", False)
    monkeypatch.setattr(settings, "anthropic_api_key", "fixture-private-key")


async def check():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
        return await client.get("/health/ai")


@pytest.mark.asyncio
async def test_visitor_cannot_call_diagnostic():
    assert (await check()).status_code in (401, 403)


@pytest.mark.asyncio
async def test_member_cannot_call_diagnostic(monkeypatch):
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: {"id": "fixture", "role": "user"})
    assert (await check()).status_code == 403


@pytest.mark.asyncio
async def test_no_provider_key(admin, monkeypatch):
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    result = await check()
    assert result.json()["status"] == "unconfigured"
    assert not result.json()["generation_enabled"]
    assert result.headers["cache-control"] == "no-store"


@pytest.mark.asyncio
@pytest.mark.parametrize("code", [200, 401, 404, 429, 503])
async def test_admin_gets_only_safe_model_status(admin, code):
    upstream = httpx.Response(code, json={"type": "model", "id": "fixture", "detail": "private-upstream-detail"})
    # Intercept at the transport so the in-process ASGI request still runs normally.
    with patch.object(httpx.AsyncHTTPTransport, "handle_async_request", new=AsyncMock(return_value=upstream)) as send:
        result = await check()
    request = send.await_args.args[0]
    send.assert_awaited_once()
    assert request.method == "GET"
    assert request.url.path == "/v1/models/" + settings.anthropic_model
    assert request.content == b""
    assert result.json()["status"] == ("ok" if code == 200 else "unavailable")
    assert "private" not in result.text and "fixture" not in result.text
    assert not result.json()["generation_enabled"]


@pytest.mark.asyncio
async def test_diagnostic_redacts_provider_exception(admin):
    with patch.object(httpx.AsyncHTTPTransport, "handle_async_request", side_effect=httpx.ConnectError("private")):
        result = await check()
    assert result.json()["status"] == "unavailable"
    assert "private" not in result.text


def test_staging_key_alone_cannot_start_generation(admin, monkeypatch):
    with pytest.raises(RuntimeError):
        settings.inference_key()
    monkeypatch.setattr(settings, "staging_ai_enabled", True)
    assert settings.inference_key() == settings.anthropic_api_key
    monkeypatch.setattr(settings, "anthropic_api_key", "")
    with pytest.raises(RuntimeError):
        settings.inference_key()


@pytest.mark.asyncio
async def test_messages_reader_handles_a_non_text_block_before_json(admin, monkeypatch):
    from services.ai_engine import _call_claude
    monkeypatch.setattr(settings, "staging_ai_enabled", True)
    blocks = [{"type": "thinking"}, {"type": "text", "text": '{"a":'}, {"type": "text", "text": '1}'}]
    reply = httpx.Response(200, json={"content": blocks}, request=httpx.Request("POST", "https://example.invalid"))
    with patch("database.get_supabase", return_value=MagicMock()), patch.object(httpx.Client, "post", return_value=reply) as send:
        assert await _call_claude("test", "test") == {"a": 1}
        assert send.call_args.kwargs["json"]["model"] == settings.anthropic_model
