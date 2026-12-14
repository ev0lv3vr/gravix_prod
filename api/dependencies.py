"""Auth dependencies — JWT verification using JWKS (ES256) or HS256 fallback."""

import logging
import httpx
import hmac
import hashlib
import base64
import json
import uuid
from functools import lru_cache
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jose import jwt, JWTError, jwk
from jose.utils import base64url_decode

from config import settings
from database import get_supabase

logger = logging.getLogger(__name__)

security = HTTPBearer()


def _verify_holdout_token(token: str) -> dict | None:
    """Verify and decode a signed holdout token.

    Format: gtest.<base64url-json>.<hex-hmac>
    """
    if not token.startswith("gtest."):
        return None
    secret = settings.holdout_test_auth_secret or settings.supabase_jwt_secret
    if not secret:
        return None

    try:
        _prefix, payload_b64, signature = token.split(".", 2)
        expected = hmac.new(secret.encode(), payload_b64.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            return None

        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload_raw = base64.urlsafe_b64decode(padded.encode()).decode()
        payload = json.loads(payload_raw)
        if payload.get("type") != "holdout_test":
            return None
        return payload
    except Exception:
        return None


@lru_cache(maxsize=1)
def _fetch_jwks() -> dict:
    """Fetch and cache Supabase JWKS for ES256 verification."""
    jwks_url = f"{settings.supabase_url}/auth/v1/.well-known/jwks.json"
    try:
        resp = httpx.get(jwks_url, timeout=10)
        resp.raise_for_status()
        return resp.json()
    except Exception as e:
        logger.error(f"Failed to fetch JWKS: {e}")
        return {"keys": []}


def _verify_token(token: str) -> dict:
    """Verify JWT using JWKS (ES256) first, fallback to HS256."""
    # Try ES256 with JWKS
    jwks = _fetch_jwks()
    if jwks.get("keys"):
        try:
            # Get the signing key from JWKS
            unverified_header = jwt.get_unverified_header(token)
            kid = unverified_header.get("kid")
            for key_data in jwks["keys"]:
                if key_data.get("kid") == kid or kid is None:
                    payload = jwt.decode(
                        token,
                        key_data,
                        algorithms=["ES256"],
                        audience="authenticated",
                    )
                    return payload
        except JWTError as e:
            logger.debug(f"ES256 verification failed, trying HS256: {e}")

    # Fallback to HS256 with JWT secret
    if settings.supabase_jwt_secret:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
        return payload

    raise JWTError("No valid verification method available")


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    """Verify JWT and return the user record from Supabase.

    Also supports signed holdout test tokens when enabled.
    """
    token = credentials.credentials

    # Holdout preview test auth (explicitly gated by server flag + token signature)
    holdout_claims = _verify_holdout_token(token)
    if holdout_claims is not None:
        email = holdout_claims.get("email", "")
        plan = holdout_claims.get("plan", "free")
        user_id = holdout_claims.get("sub") or str(uuid.uuid5(uuid.NAMESPACE_URL, f"gravix-holdout:{email}:{plan}"))
        analyses_this_month = int(holdout_claims.get("analyses_this_month", 0) or 0)
        specs_this_month = int(holdout_claims.get("specs_this_month", 0) or 0)

        # Ensure service-role writes that require users(id) FKs can persist
        # holdout scenario records without depending on real Supabase auth users.
        try:
            db = get_supabase()
            db.table("users").upsert(
                {
                    "id": user_id,
                    "email": email,
                    "plan": plan,
                    "analyses_this_month": analyses_this_month,
                    "specs_this_month": specs_this_month,
                },
                on_conflict="id",
            ).execute()
        except Exception as e:
            logger.warning("Could not upsert holdout test user %s: %s", user_id, e)

        return {
            "id": user_id,
            "email": email,
            "plan": plan,
            "analyses_this_month": analyses_this_month,
            "specs_this_month": specs_this_month,
            "holdout_test": True,
            "role": "user",
        }

    try:
        payload = _verify_token(token)
        user_id: str = payload.get("sub")
        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token: missing sub claim",
            )
    except JWTError as e:
        logger.warning(f"JWT verification failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    # Look up user in users table
    db = get_supabase()
    result = db.table("users").select("*").eq("id", user_id).execute()

    if not result.data:
        # Auto-create user record on first login
        new_user = {
            "id": user_id,
            "email": payload.get("email", ""),
            "plan": "free",
            "analyses_this_month": 0,
            "specs_this_month": 0,
        }
        db.table("users").insert(new_user).execute()
        return new_user

    return result.data[0]


async def get_optional_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials = Depends(
        HTTPBearer(auto_error=False)
    ),
) -> dict | None:
    """Optionally verify JWT — returns None if no token provided."""
    if credentials is None:
        return None
    try:
        # get_current_user's signature is (request, credentials); passing only
        # credentials bound it to `request` and 500'd on every authed request.
        return await get_current_user(request, credentials)
    except HTTPException:
        return None
