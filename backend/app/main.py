"""TalentFlow API entry point.

Run:  uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
"""
from __future__ import annotations

import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import router
from app.core.config import APP_NAME, APP_VERSION, CORS_ORIGINS
from app.core.permissions import DomainValidationError, NotFound, PermissionDenied, WorkflowError
from app.database.init_db import init_db

if sys.version_info < (3, 11):  # fail fast with a clear message
    raise RuntimeError(f"TalentFlow requires Python 3.11+, found {sys.version.split()[0]}")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=f"{APP_NAME} API",
    version=APP_VERSION,
    description="Recruitment management and candidate workflow API. "
                "Send the acting role in the `X-Demo-Role` header (owner, agent, requester, recruiter, viewer).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


def _err(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"detail": message, "code": code})


@app.exception_handler(PermissionDenied)
async def _denied(_: Request, exc: PermissionDenied):
    return _err(403, "permission_denied", exc.message)


@app.exception_handler(WorkflowError)
async def _workflow(_: Request, exc: WorkflowError):
    return _err(409, "invalid_transition", exc.message)


@app.exception_handler(NotFound)
async def _not_found(_: Request, exc: NotFound):
    return _err(404, "not_found", exc.message)


@app.exception_handler(DomainValidationError)
async def _invalid(_: Request, exc: DomainValidationError):
    return _err(422, "validation_error", exc.message)


@app.exception_handler(RequestValidationError)
async def _request_invalid(_: Request, exc: RequestValidationError):
    msgs = []
    for e in exc.errors():
        loc = ".".join(str(p) for p in e.get("loc", []) if p != "body")
        msg = str(e.get("msg", "")).removeprefix("Value error, ")
        msgs.append(f"{loc}: {msg}" if loc else msg)
    return JSONResponse(status_code=422, content={"detail": "; ".join(msgs), "code": "validation_error",
                                                  "errors": msgs})


app.include_router(router)


@app.get("/", tags=["system"])
def root():
    return {"service": APP_NAME, "version": APP_VERSION, "docs": "/docs", "health": "/api/health"}
