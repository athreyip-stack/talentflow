"""Create tables and seed from the supplied practice-data.csv on first run.

Run directly:  python -m app.database.init_db [--reset]
"""
from __future__ import annotations

import sys

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import SEED_FILE
from app.database.session import Base, SessionLocal, engine
from app.models.models import Application, ImportBatch
from app.services import import_service


def seed(db: Session) -> None:
    if not SEED_FILE.exists():
        raise FileNotFoundError(f"Seed file not found: {SEED_FILE}")
    import_service.commit_import(db, "system", SEED_FILE.name, SEED_FILE.read_bytes(),
                                 mode="seed", store_file=False, stored_path=str(SEED_FILE))


def init_db(reset: bool = False, bind=engine) -> None:
    if reset:
        Base.metadata.drop_all(bind)
    Base.metadata.create_all(bind)
    with Session(bind=bind, expire_on_commit=False) as db:
        empty = (db.scalar(select(func.count(Application.id))) == 0
                 and db.scalar(select(func.count(ImportBatch.id))) == 0)
        if empty:
            seed(db)


if __name__ == "__main__":
    init_db(reset="--reset" in sys.argv)
    with SessionLocal() as s:
        print(f"Database ready: {s.scalar(select(func.count(Application.id)))} applications.")
