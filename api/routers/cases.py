"""Public case library router."""

import logging
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from dependencies import get_current_user
from middleware.plan_gate import plan_gate
from database import get_supabase
from schemas.case import CaseListItem, CaseDetail

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/cases", tags=["cases"])


@router.get("", response_model=list[CaseListItem])
async def list_cases(
    response: Response,
    material_category: Optional[str] = Query(None),
    failure_mode: Optional[str] = Query(None),
    industry: Optional[str] = Query(None),
    limit: int = Query(20, le=100),
    offset: int = Query(0),
):
    """List public cases with optional filters."""
    # Sprint 10.3: Cache case library for 2 minutes
    response.headers["Cache-Control"] = "public, max-age=120"
    
    db = get_supabase()

    try:
        query = db.table("cases").select("*")

        if material_category:
            query = query.eq("material_category", material_category)
        if failure_mode:
            query = query.eq("failure_mode", failure_mode)
        if industry:
            query = query.eq("industry", industry)

        result = (
            query.order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )

        return [CaseListItem(**item) for item in result.data]
    except Exception as e:
        logger.warning(f"Cases query failed (table may not exist): {e}")
        raise HTTPException(status_code=503, detail="Case library unavailable") from e


@router.get("/{case_id}", response_model=CaseDetail)
async def get_case(
    case_id: str,
    user: dict = Depends(get_current_user),
    _gate: None = Depends(plan_gate("cases.details")),
):
    """Get a specific case by ID or slug."""
    db = get_supabase()

    try:
        # Postgres rejects a slug passed to a UUID column before returning rows.
        try:
            UUID(case_id)
            column = "id"
        except ValueError:
            column = "slug"
        result = db.table("cases").select("*").eq(column, case_id).execute()
    except Exception as e:
        # Guard: cases table may not exist yet
        logger.warning(f"Cases detail query failed (table may not exist): {e}")
        raise HTTPException(status_code=404, detail="Case library is not yet available")

    if not result.data:
        raise HTTPException(status_code=404, detail="Case not found")

    # Increment view count
    case = result.data[0]
    try:
        db.table("cases").update(
            {"views": case.get("views", 0) + 1}
        ).eq("id", case["id"]).execute()
    except Exception:
        pass  # Non-critical

    return CaseDetail(**case)
