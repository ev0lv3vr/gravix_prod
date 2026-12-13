"""Health check endpoint."""

from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, Response

from routers.admin import get_admin_user

from config import settings
from schemas.common import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check(response: Response):
    # Sprint 10.3: Health endpoint should not be cached
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    return HealthResponse(
        status="ok",
        version="2.0.0",
        environment=settings.environment,
    )


@router.get("/health/ai")
async def ai_health_check(response: Response, _admin: dict = Depends(get_admin_user)):
    """Check model visibility without submitting a prompt or returning credentials."""
    response.headers["Cache-Control"] = "no-store"
    model = settings.anthropic_model
    result = {"model": model, "generation_enabled": settings.inference_enabled}
    if not settings.anthropic_api_key.strip():
        return {**result, "status": "unconfigured"}

    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
            resp = await client.get(
                "https://api.anthropic.com/v1/models/" + quote(model, safe=""),
                headers={
                    "x-api-key": settings.anthropic_api_key,
                    "anthropic-version": "2023-06-01",
                },
            )
        if resp.status_code != 200:
            return {**result, "status": "unavailable", "http_status": resp.status_code}
        metadata = resp.json()
        if isinstance(metadata, dict) and metadata.get("id") and metadata.get("type") == "model":
            return {**result, "status": "ok"}
    except (httpx.HTTPError, ValueError):
        pass
    return {**result, "status": "unavailable"}


@router.get("/")
async def root():
    return {"status": "ok", "service": "gravix-api", "version": "2.0.0"}
