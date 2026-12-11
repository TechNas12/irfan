"""Tables used by the admin console: background jobs and saved ingestion presets."""
from datetime import datetime, timezone

from sqlalchemy import Column, Integer, String, Text, DateTime, Float, ForeignKey

from src.models.base import Base


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class AdminJob(Base):
    __tablename__ = "admin_jobs"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    type        = Column(String, nullable=False, index=True)   # ingest | backfill | train | evaluate | promote | snapshot
    label       = Column(String, nullable=True)
    params      = Column(Text, nullable=True)                  # JSON
    status      = Column(String, nullable=False, default="queued", index=True)  # queued|running|succeeded|failed|cancelled
    progress    = Column(Float, nullable=False, default=0.0)   # 0..1
    message     = Column(String, nullable=True)                # one-line current state
    log         = Column(Text, nullable=False, default="")
    result      = Column(Text, nullable=True)                  # JSON
    error       = Column(Text, nullable=True)
    created_by  = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at  = Column(DateTime, nullable=False, default=utcnow)
    started_at  = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)


class IngestionPreset(Base):
    __tablename__ = "ingestion_presets"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    name        = Column(String, nullable=False, unique=True)
    recipes     = Column(Text, nullable=False)                 # JSON list of recipes
    created_by  = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at  = Column(DateTime, nullable=False, default=utcnow)
