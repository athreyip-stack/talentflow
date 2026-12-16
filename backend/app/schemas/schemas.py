"""Request schemas (Pydantic v2). Responses are plain dicts built by services."""
from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

AppRole = Literal["owner", "agent", "requester"]
ReviewerRole = Literal["recruiter", "viewer"]
Status = Literal["pending", "open", "closed"]


class ApplicationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    application_id: Optional[str] = Field(None, max_length=64, description="Leave empty to auto-generate")
    role: AppRole
    reviewer_role: ReviewerRole
    submitted_date: Optional[str] = Field(None, max_length=64, description="ISO 8601; defaults to now")
    candidate_display_name: Optional[str] = Field(None, max_length=120)
    candidate_notes: Optional[str] = Field(None, max_length=2000)

    @model_validator(mode="before")
    @classmethod
    def no_status(cls, data: Any):
        if isinstance(data, dict) and "status" in data:
            raise ValueError("New applications always start as 'pending'; status cannot be supplied.")
        return data


class ApplicationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reviewer_role: Optional[ReviewerRole] = None
    submitted_date: Optional[str] = Field(None, min_length=1, max_length=64)

    @model_validator(mode="before")
    @classmethod
    def no_status(cls, data: Any):
        if isinstance(data, dict) and "status" in data:
            raise ValueError("Status cannot be edited directly. Use a workflow transition.")
        return data


class TransitionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Optional[str] = Field(None, max_length=32)
    to_status: Optional[str] = Field(None, max_length=32)
    note: Optional[str] = Field(None, max_length=1000)


class CandidateUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: Optional[str] = Field(None, max_length=120)
    notes: Optional[str] = Field(None, max_length=2000)
