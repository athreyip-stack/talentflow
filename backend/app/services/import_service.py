"""CSV / JSON import: parse, validate, detect duplicates, persist.

Rules (see docs/DATA_IMPORT.md):
  * All five source columns are required; a file missing one is rejected whole.
  * Values must be text. JSON numbers, booleans, lists and nulls are rejected.
  * role / status / reviewer_role must be one of the observed permitted values.
    Leading and trailing spaces are trimmed and case is lowered, with a warning.
  * submitted_date is required. Values that are not ISO 8601 are KEPT as text
    with a warning, because the supplied data never uses ISO dates although the
    data dictionary says it should.
  * Duplicates (inside the file, or already in the database) are rejected,
    never merged or overwritten.
  * Every row gets a recorded outcome. Nothing is silently discarded.
"""
from __future__ import annotations

import csv
import io
import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import IMPORTS_DIR
from app.core.domain import PERMITTED_VALUES, SOURCE_FIELDS
from app.models.models import (
    Application, Candidate, ImportBatch, ImportRowResult, StatusHistory, utcnow,
)
from app.services import activity_service

ID_PATTERN = re.compile(r"^APPLICATION-\d{4,}$")


@dataclass
class ParsedUpload:
    filename: str
    file_format: str
    columns: list[str] = field(default_factory=list)
    rows: list[dict[str, Any]] = field(default_factory=list)
    file_errors: list[str] = field(default_factory=list)
    file_warnings: list[str] = field(default_factory=list)


@dataclass
class RowResult:
    row_number: int
    application_id: Optional[str]
    outcome: str  # valid | rejected | duplicate
    errors: list[str]
    warnings: list[str]
    raw: dict[str, Any]
    clean: Optional[dict[str, Any]] = None


def _jsonable(row: dict) -> dict:
    out = {}
    for k, v in row.items():
        key = "__unexpected_extra_values__" if k is None else str(k)
        out[key] = v
    return out


def parse_upload(filename: str, content: bytes) -> ParsedUpload:
    name = filename or "upload"
    ext = Path(name).suffix.lower()
    if ext not in (".csv", ".json"):
        stripped = content.lstrip()[:1]
        ext = ".json" if stripped in (b"[", b"{") else ".csv"
    parsed = ParsedUpload(filename=name, file_format=ext.lstrip("."))

    if not content or not content.strip():
        parsed.file_errors.append("The file is empty.")
        return parsed
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        parsed.file_errors.append("The file is not valid UTF-8 text.")
        return parsed

    if parsed.file_format == "json":
        try:
            data = json.loads(text)
        except json.JSONDecodeError as exc:
            parsed.file_errors.append(f"Invalid JSON: {exc.msg} (line {exc.lineno}).")
            return parsed
        if isinstance(data, dict) and isinstance(data.get("records"), list):
            data = data["records"]
        if not isinstance(data, list):
            parsed.file_errors.append("JSON input must be an array of record objects.")
            return parsed
        cols: list[str] = []
        for item in data:
            if isinstance(item, dict):
                for k in item:
                    if k not in cols:
                        cols.append(k)
            parsed.rows.append(item if isinstance(item, dict) else {"__value__": item})
        parsed.columns = cols
    else:
        reader = csv.DictReader(io.StringIO(text))
        parsed.columns = [c.strip() for c in (reader.fieldnames or [])]
        if not parsed.columns:
            parsed.file_errors.append("The CSV file has no header row.")
            return parsed
        reader.fieldnames = parsed.columns
        parsed.rows = [_jsonable(r) for r in reader]
        if not parsed.rows:
            parsed.file_errors.append("The file contains a header row but no data records.")

    if parsed.file_format == "csv" or parsed.rows:
        missing = [c for c in SOURCE_FIELDS if c not in parsed.columns]
        if missing:
            parsed.file_errors.append(
                "Missing required column(s): " + ", ".join(missing)
                + ". Expected: " + ", ".join(SOURCE_FIELDS) + "."
            )
        extra = [c for c in parsed.columns if c not in SOURCE_FIELDS]
        if extra:
            parsed.file_warnings.append(
                "Unrecognised column(s) ignored but kept in the raw record: " + ", ".join(extra) + "."
            )
    if parsed.file_format == "json" and not parsed.rows and not parsed.file_errors:
        parsed.file_errors.append("The JSON array contains no records.")
    return parsed


def validate_row(raw: dict[str, Any], row_number: int) -> RowResult:
    errors: list[str] = []
    warnings: list[str] = []
    clean: dict[str, Any] = {}

    if "__value__" in raw:
        return RowResult(row_number, None, "rejected",
                         ["Record is not an object with named fields."], [], raw)
    if raw.get("__unexpected_extra_values__"):
        errors.append("Row has more values than the header has columns.")

    for f in SOURCE_FIELDS:
        if f not in raw:
            errors.append(f"{f}: field is missing.")
            continue
        v = raw[f]
        if v is None:
            errors.append(f"{f}: required value is missing (null).")
            continue
        if not isinstance(v, str):
            errors.append(f"{f}: expected text but received {type(v).__name__} ({v!r}).")
            continue
        s = v.strip()
        if s != v:
            warnings.append(f"{f}: leading/trailing spaces trimmed.")
        if s == "":
            errors.append(f"{f}: required value is empty.")
            continue
        if f in PERMITTED_VALUES:
            low = s.lower()
            if low != s:
                warnings.append(f"{f}: '{s}' normalised to lower case '{low}'.")
            if low not in PERMITTED_VALUES[f]:
                errors.append(
                    f"{f}: '{s}' is not a permitted value. Allowed: "
                    + ", ".join(PERMITTED_VALUES[f]) + "."
                )
                continue
            s = low
        if f == "application_id":
            if len(s) > 64:
                errors.append("application_id: longer than 64 characters.")
                continue
            if not ID_PATTERN.match(s):
                warnings.append(
                    f"application_id: '{s}' does not follow the APPLICATION-0000 pattern of the supplied data."
                )
        if f == "submitted_date":
            try:
                clean["submitted_at"] = datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
            except ValueError:
                clean["submitted_at"] = None
                warnings.append(
                    "submitted_date: not an ISO 8601 date/time (the data dictionary says it should be); "
                    "kept unchanged as text."
                )
        clean[f] = s

    app_id = clean.get("application_id") or (
        raw.get("application_id") if isinstance(raw.get("application_id"), str) else None
    )
    outcome = "rejected" if errors else "valid"
    return RowResult(row_number, app_id, outcome, errors, warnings, raw,
                     clean if not errors else None)


def analyse(db: Session, parsed: ParsedUpload) -> list[RowResult]:
    if parsed.file_errors:
        return []
    existing = set(db.scalars(select(Application.application_id)).all())
    first_seen: dict[str, int] = {}
    results: list[RowResult] = []
    for i, raw in enumerate(parsed.rows, start=1):
        r = validate_row(raw, i)
        if r.outcome == "valid":
            aid = r.clean["application_id"]
            if aid in first_seen:
                r.outcome = "duplicate"
                r.errors.append(f"Duplicate of row {first_seen[aid]} in this file ({aid}).")
                r.clean = None
            elif aid in existing:
                r.outcome = "duplicate"
                r.errors.append(f"{aid} already exists in the database; not overwritten.")
                r.clean = None
            else:
                first_seen[aid] = i
        results.append(r)
    return results


def summarise(parsed: ParsedUpload, results: list[RowResult]) -> dict[str, Any]:
    return {
        "filename": parsed.filename,
        "file_format": parsed.file_format,
        "columns": parsed.columns,
        "file_errors": parsed.file_errors,
        "file_warnings": parsed.file_warnings,
        "total_rows": len(parsed.rows),
        "valid_count": sum(r.outcome == "valid" for r in results),
        "rejected_count": sum(r.outcome == "rejected" for r in results),
        "duplicate_count": sum(r.outcome == "duplicate" for r in results),
        "warning_count": sum(1 for r in results if r.warnings),
        "rows": [
            {"row_number": r.row_number, "application_id": r.application_id, "outcome": r.outcome,
             "errors": r.errors, "warnings": r.warnings, "raw": r.raw}
            for r in results
        ],
    }


def create_application_record(
    db: Session, clean: dict[str, Any], actor: str, origin: str,
    batch_id: Optional[int] = None, source_row: Optional[dict] = None, note: Optional[str] = None,
) -> Application:
    app = Application(
        application_id=clean["application_id"], role=clean["role"], status=clean["status"],
        submitted_date_raw=clean["submitted_date"], submitted_at=clean.get("submitted_at"),
        reviewer_role=clean["reviewer_role"], origin=origin, import_batch_id=batch_id,
        source_row=source_row,
    )
    db.add(app)
    db.flush()
    cand = Candidate(application_pk=app.id, display_name=clean.get("display_name"),
                     notes=clean.get("notes"), candidate_ref=f"TMP-{app.id}")
    db.add(cand)
    db.flush()
    cand.candidate_ref = f"CAND-{cand.id:04d}"
    db.add(StatusHistory(
        application_pk=app.id, from_status=None, to_status=app.status,
        action="imported" if origin in ("seed", "import") else "created",
        actor_role=actor, note=note,
    ))
    return app


def _store_original(filename: str, content: bytes) -> str:
    IMPORTS_DIR.mkdir(parents=True, exist_ok=True)
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", Path(filename).name) or "upload"
    stamp = utcnow().strftime("%Y%m%dT%H%M%S%f")
    path = IMPORTS_DIR / f"{stamp}_{safe}"
    path.write_bytes(content)  # new file every time; the uploaded file is never overwritten
    return str(path)


def commit_import(
    db: Session, actor: str, filename: str, content: bytes,
    mode: str = "upload", store_file: bool = True, stored_path: Optional[str] = None,
) -> ImportBatch:
    parsed = parse_upload(filename, content)
    results = analyse(db, parsed)
    if store_file and stored_path is None:
        stored_path = _store_original(filename, content)

    batch = ImportBatch(
        actor_role=actor, filename=parsed.filename, stored_path=stored_path,
        file_format=parsed.file_format, mode=mode,
        status="failed" if parsed.file_errors else "completed",
        total_rows=len(parsed.rows), file_errors=parsed.file_errors,
        file_warnings=parsed.file_warnings,
    )
    db.add(batch)
    db.flush()

    origin = "seed" if mode == "seed" else "import"
    for r in results:
        outcome = r.outcome
        if r.outcome == "valid":
            create_application_record(db, r.clean, actor, origin, batch.id, r.raw,
                                      note=f"Import batch #{batch.id}, row {r.row_number}")
            outcome = "imported"
        db.add(ImportRowResult(batch_id=batch.id, row_number=r.row_number,
                               application_id=r.application_id, outcome=outcome,
                               errors=r.errors, warnings=r.warnings, raw=r.raw))
    batch.imported_count = sum(r.outcome == "valid" for r in results)
    batch.rejected_count = sum(r.outcome == "rejected" for r in results)
    batch.duplicate_count = sum(r.outcome == "duplicate" for r in results)
    batch.warning_count = sum(1 for r in results if r.warnings)

    if parsed.file_errors:
        desc = f"Import of {parsed.filename} failed: " + " ".join(parsed.file_errors)
        outcome = "error"
    else:
        desc = (f"Imported {batch.imported_count} of {batch.total_rows} records from {parsed.filename} "
                f"({batch.rejected_count} rejected, {batch.duplicate_count} duplicates, "
                f"{batch.warning_count} with warnings).")
        outcome = "success"
    activity_service.log(db, actor, "import", "seed_import" if mode == "seed" else "data_import",
                         desc, outcome=outcome, entity_ref=f"BATCH-{batch.id}",
                         details={"batch_id": batch.id})
    db.commit()
    db.refresh(batch)
    return batch
