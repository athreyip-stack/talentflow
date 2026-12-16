"""Shared API dependencies."""
from __future__ import annotations

from typing import Optional

from fastapi import Header, HTTPException

from app.core.domain import ACTOR_ROLES


def get_actor(x_demo_role: Optional[str] = Header(None, alias="X-Demo-Role")) -> str:
    """Resolve the acting role from the X-Demo-Role header.

    This is a local demo identity, not authentication: every endpoint still
    checks what that role is allowed to do on the server.
    """
    if not x_demo_role:
        raise HTTPException(401, detail="Missing X-Demo-Role header. Choose a role in the TalentFlow header.")
    role = x_demo_role.strip().lower()
    if role not in ACTOR_ROLES:
        raise HTTPException(400, detail=f"Unknown role '{x_demo_role}'. Allowed: {', '.join(ACTOR_ROLES)}.")
    return role
