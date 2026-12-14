"""Report templates router — list OEM report templates."""

import logging

from fastapi import APIRouter, Depends, HTTPException

from dependencies import get_current_user
from database import get_supabase
from schemas.templates import TemplateResponse, TemplateListItem

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/v1/templates", tags=["templates"])


def _template_config(row: dict) -> dict:
    cfg = row.get("template_config")
    return cfg if isinstance(cfg, dict) else {}


def _template_common(row: dict) -> dict:
    """Map a report_templates DB row to the API's field names.

    The table stores template_name/template_type/template_config; the API
    exposes name/slug/description/oem_standard. Selecting the API names directly
    made every /v1/templates call 500 (unknown columns).
    """
    cfg = _template_config(row)
    return {
        "id": row["id"],
        "name": row.get("template_name") or "",
        "slug": row.get("template_type") or "",
        "description": cfg.get("description"),
        "oem_standard": cfg.get("oem_standard") or row.get("template_type"),
        "is_active": bool(row.get("is_active", True)),
    }


@router.get("", response_model=list[TemplateListItem])
async def list_templates(
    user: dict = Depends(get_current_user),
):
    """List available report templates."""
    db = get_supabase()

    result = (
        db.table("report_templates")
        .select("id, template_name, template_type, template_config, is_active")
        .eq("is_active", True)
        .order("template_name", desc=False)
        .execute()
    )

    return [TemplateListItem(**_template_common(row)) for row in result.data]


@router.get("/{template_id}", response_model=TemplateResponse)
async def get_template(
    template_id: str,
    user: dict = Depends(get_current_user),
):
    """Get a single report template by ID."""
    db = get_supabase()

    result = (
        db.table("report_templates")
        .select("*")
        .eq("id", template_id)
        .execute()
    )

    if not result.data:
        raise HTTPException(status_code=404, detail="Template not found")

    row = result.data[0]
    return TemplateResponse(
        **_template_common(row),
        template_data=_template_config(row),
        created_at=row.get("created_at"),
    )
