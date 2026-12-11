"""
Background job runner for the admin console.

One worker thread runs jobs one at a time (ingestion, backfill, training and
evaluation all hit the single SQLite file and the CPU, so they never overlap).
Each job's log and progress live in memory while it runs and are flushed to the
admin_jobs table every couple of seconds and when it ends.

Handlers are plain functions `fn(ctx: JobContext, params: dict) -> dict | None`
registered with @handler("type").
"""
import json
import logging
import threading
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from src.models import SessionLocal, AdminJob

_HANDLERS: dict = {}
_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="admin-job")
_live: dict = {}            # job_id -> JobContext (queued or running)
_lock = threading.Lock()

MAX_LOG_CHARS = 400_000     # keep the newest part of very long logs
FLUSH_EVERY_S = 2.0


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class JobCancelled(Exception):
    pass


def handler(job_type: str):
    def deco(fn):
        _HANDLERS[job_type] = fn
        return fn
    return deco


class _ThreadLogHandler(logging.Handler):
    """Copies records logged from the job's own thread into the job log."""

    def __init__(self, ctx, thread_id):
        super().__init__(level=logging.INFO)
        self.ctx, self.thread_id = ctx, thread_id

    def emit(self, record):
        if record.thread == self.thread_id:
            self.ctx._append(record.getMessage())


class JobContext:
    def __init__(self, job_id: int, job_type: str, params: dict, user_id):
        self.id = job_id
        self.type = job_type
        self.params = params
        self.user_id = user_id
        self.status = "queued"
        self.progress = 0.0
        self.message = "Queued"
        self.lines: list = []
        self.cancel_requested = False
        self._last_flush = 0.0

    # ── called by handlers ───────────────────────────────────────
    def log(self, msg: str):
        # goes through the shared "pipeline" logger, so it reaches the job log
        # via the thread handler and the log file
        from src.utils.logger import log
        log(msg)

    def set_progress(self, fraction: float, message: str = None):
        self.progress = max(0.0, min(1.0, float(fraction)))
        if message:
            self.message = message
        self._maybe_flush()

    def cancelled(self) -> bool:
        return self.cancel_requested

    def check_cancel(self):
        if self.cancel_requested:
            raise JobCancelled()

    # ── internals ────────────────────────────────────────────────
    def _append(self, line: str):
        ts = datetime.now().strftime("%H:%M:%S")
        self.lines.append(f"{ts}  {line}")
        self._maybe_flush()

    def log_text(self) -> str:
        text = "\n".join(self.lines)
        return text[-MAX_LOG_CHARS:]

    def _maybe_flush(self, force=False):
        now = time.monotonic()
        if not force and now - self._last_flush < FLUSH_EVERY_S:
            return
        self._last_flush = now
        _update(self.id, progress=self.progress, message=self.message, log=self.log_text(), status=self.status)


def _update(job_id: int, **fields):
    session = SessionLocal()
    try:
        job = session.get(AdminJob, job_id)
        if job is None:
            return
        for k, v in fields.items():
            setattr(job, k, v)
        session.commit()
    except Exception:
        session.rollback()
    finally:
        session.close()


def _run(ctx: JobContext):
    if ctx.cancel_requested:
        ctx.status = "cancelled"
        _update(ctx.id, status="cancelled", message="Cancelled before start", finished_at=_now())
        _live.pop(ctx.id, None)
        return

    ctx.status = "running"
    ctx.message = "Running"
    _update(ctx.id, status="running", started_at=_now(), message="Running")

    pipeline_logger = logging.getLogger("pipeline")
    pipeline_logger.setLevel(logging.INFO)
    h = _ThreadLogHandler(ctx, threading.get_ident())
    pipeline_logger.addHandler(h)
    result, error = None, None
    try:
        fn = _HANDLERS[ctx.type]
        result = fn(ctx, ctx.params) or {}
        ctx.status = "cancelled" if ctx.cancel_requested else "succeeded"
        ctx.progress = 1.0 if ctx.status == "succeeded" else ctx.progress
        ctx.message = "Cancelled" if ctx.cancel_requested else "Done"
    except (JobCancelled, InterruptedError):
        ctx.status, ctx.message = "cancelled", "Cancelled"
    except Exception as e:  # noqa: BLE001 — any failure is reported on the job
        ctx.status, ctx.message = "failed", str(e)[:300]
        error = "".join(traceback.format_exception(e))
        ctx._append(f"❌ {e}")
    finally:
        pipeline_logger.removeHandler(h)
        _update(
            ctx.id,
            status=ctx.status,
            progress=ctx.progress,
            message=ctx.message,
            log=ctx.log_text(),
            result=json.dumps(result, default=str) if result is not None else None,
            error=error,
            finished_at=_now(),
        )
        _live.pop(ctx.id, None)


def submit(job_type: str, params: dict, user_id=None, label: str = None) -> int:
    if job_type not in _HANDLERS:
        raise ValueError(f"Unknown job type: {job_type}")
    session = SessionLocal()
    try:
        job = AdminJob(type=job_type, label=label, params=json.dumps(params, default=str),
                       status="queued", progress=0.0, message="Queued", log="", created_by=user_id)
        session.add(job)
        session.commit()
        job_id = job.id
    finally:
        session.close()
    ctx = JobContext(job_id, job_type, params, user_id)
    with _lock:
        _live[job_id] = ctx
    _executor.submit(_run, ctx)
    return job_id


def cancel(job_id: int) -> bool:
    ctx = _live.get(job_id)
    if not ctx:
        return False
    ctx.cancel_requested = True
    ctx.message = "Cancelling…"
    return True


def is_busy() -> bool:
    return any(c.status in ("queued", "running") for c in _live.values())


def recover_interrupted():
    """Jobs left queued/running by a previous process can never finish: mark them failed."""
    session = SessionLocal()
    try:
        for job in session.query(AdminJob).filter(AdminJob.status.in_(["queued", "running"])).all():
            if job.id in _live:
                continue
            job.status = "failed"
            job.message = "Interrupted (server restarted)"
            job.finished_at = _now()
        session.commit()
    finally:
        session.close()


def job_dict(job: AdminJob, with_log: bool = False) -> dict:
    live = _live.get(job.id)
    d = {
        "id": job.id,
        "type": job.type,
        "label": job.label,
        "status": live.status if live else job.status,
        "progress": live.progress if live else job.progress,
        "message": live.message if live else job.message,
        "params": json.loads(job.params) if job.params else None,
        "result": json.loads(job.result) if job.result else None,
        "error": job.error,
        "created_by": job.created_by,
        "created_at": job.created_at.isoformat() + "Z" if job.created_at else None,
        "started_at": job.started_at.isoformat() + "Z" if job.started_at else None,
        "finished_at": job.finished_at.isoformat() + "Z" if job.finished_at else None,
    }
    if with_log:
        d["log"] = live.log_text() if live else (job.log or "")
    return d


def wait_idle(timeout: float = 60.0) -> bool:
    """Test helper: block until no job is queued or running."""
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if not _live:
            return True
        time.sleep(0.05)
    return False
