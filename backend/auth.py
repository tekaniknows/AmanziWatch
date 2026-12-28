import os
import logging

import httpx

from fastapi import Depends, HTTPException
from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials,
)
from supabase import create_client
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(
    Path(__file__).resolve().parents[1] / ".env"
)

logger = logging.getLogger(__name__)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_PUBLISHABLE_KEY = os.getenv(
    "SUPABASE_PUBLISHABLE_KEY"
)

if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
    raise RuntimeError(
        "Missing Supabase authentication configuration."
    )

security = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials

    try:
        response = httpx.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": f"Bearer {token}",
            },
            timeout=10,
        )

        if response.status_code in (401, 403):
            raise HTTPException(
                status_code=401,
                detail="Invalid or expired access token.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        response.raise_for_status()

        user = response.json()

        if not user.get("id"):
            raise HTTPException(
                status_code=401,
                detail="Invalid user session.",
            )

        return {
            "id": user["id"],
            "email": user.get("email"),
            "access_token": token,
        }

    except HTTPException:
        raise

    except (httpx.HTTPError, ValueError):
        logger.exception("Authentication service unavailable")

        raise HTTPException(
            status_code=503,
            detail="Authentication service unavailable.",
        )


def get_user_database(
    user: dict = Depends(get_current_user),
):
    client = create_client(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
    )

    client.postgrest.auth(user["access_token"])

    return client


def require_community_membership(
    client=Depends(get_user_database),
):
    memberships = (
        client.table("community_members")
        .select("community_id, role")
        .execute()
        .data
    )

    if not memberships:
        raise HTTPException(
            status_code=403,
            detail="No authorised community membership.",
        )

    return client