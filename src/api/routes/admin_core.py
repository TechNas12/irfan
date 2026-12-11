"""Admin console: access, jobs, system status, DB snapshots, data browser, graph."""
import os
import platform
import shutil
import sqlite3
import time
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import text

from config import settings
from src.admin import embeddings, graph, jobs
from src.api.auth import require_admin
from src.ml import registry
from src.models import SessionLocal, User, AdminJob, engine

router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(require_admin)])
STARTED_AT = time.time()


# ── Access ───────────────────────────────────────────────────────────
class AdminFlag(BaseModel):
    is_admin: bool


@router.get("/users")
def list_users(q: str = ""):
    session = SessionLocal()
    try:
        query = session.query(User)
        if q:
            like = f"%{q}%"
            query = query.filter((User.email.ilike(like)) | (User.username.ilike(like)))
        users = query.order_by(User.is_admin.desc(), User.id).limit(500).all()
        counts = dict(session.execute(text(
            "SELECT user_id, COUNT(*) FROM user_watched_movies GROUP BY user_id")).all())
        return [{"id": u.id, "username": u.username, "email": u.email, "is_admin": bool(u.is_admin),
                 "watched": counts.get(u.id, 0)} for u in users]
    finally:
        session.close()


@router.patch("/users/{user_id}")
def set_admin(user_id: int, body: AdminFlag, me: User = Depends(require_admin)):
    session = SessionLocal()
    try:
        user = session.get(User, user_id)
        if not user:
            raise HTTPException(404, "User not found")
        if not body.is_admin:
            if user.id == me.id:
                raise HTTPException(400, "You cannot remove your own admin access")
            if session.query(User).filter(User.is_admin.is_(True)).count() <= 1:
                raise HTTPException(400, "At least one admin must remain")
        user.is_admin = body.is_admin
        session.commit()
        return {"id": user.id, "is_admin": bool(user.is_admin)}
    finally:
        session.close()


# ── Jobs ─────────────────────────────────────────────────────────────
@router.get("/jobs")
def list_jobs(type: Optional[str] = None, limit: int = 30):
    session = SessionLocal()
    try:
        q = session.query(AdminJob)
        if type:
            q = q.filter(AdminJob.type == type)
        return [jobs.job_dict(j) for j in q.order_by(AdminJob.id.desc()).limit(min(limit, 200)).all()]
    finally:
        session.close()


@router.get("/jobs/{job_id}")
def get_job(job_id: int):
    session = SessionLocal()
    try:
        job = session.get(AdminJob, job_id)
        if not job:
            raise HTTPException(404, "Job not found")
        return jobs.job_dict(job, with_log=True)
    finally:
        session.close()


@router.post("/jobs/{job_id}/cancel")
def cancel_job(job_id: int):
    if not jobs.cancel(job_id):
        raise HTTPException(400, "Job is not queued or running")
    return {"ok": True}


# ── System ───────────────────────────────────────────────────────────
def _disk(path: Path):
    try:
        p = path if path.exists() else path.parent
        u = shutil.disk_usage(p)
        return {"path": str(path), "total": u.total, "used": u.used, "free": u.free}
    except OSError:
        return {"path": str(path)}


@router.get("/system")
def system(request: Request):
    from src.pipeline import ratings_ingestor
    rec = getattr(request.app.state, "recommender", None)
    ok, why = registry.training_available()
    session = SessionLocal()
    try:
        counts = {t: session.execute(text(f"SELECT COUNT(*) FROM {t}")).scalar() for t in [
            "movies", "people", "genres", "keywords", "companies", "collections", "countries",
            "languages", "movie_crew", "ratings", "users"]}
        counts["movies_with_details"] = session.execute(
            text("SELECT COUNT(*) FROM movies WHERE details_version IS NOT NULL")).scalar()
        last = session.query(AdminJob).order_by(AdminJob.id.desc()).limit(8).all()
        recent = [jobs.job_dict(j) for j in last]
    finally:
        session.close()
    active = registry.get_active_id()
    return {
        "status": "ok" if rec is not None else "degraded",
        "uptime_s": round(time.time() - STARTED_AT),
        "model": {
            "active_version": active,
            "active_meta": registry.read_meta(active) if active else None,
            "served_version": getattr(request.app.state, "model_version", None),
            "content_shape": list(rec.content_matrix.shape) if rec else None,
            "collab_shape": list(rec.collab_factors.shape) if rec else None,
            "collab_weight": rec.collab_weight if rec else None,
            "versions": len(registry.list_versions()),
        },
        "db": {
            "path": str(settings.DB_PATH),
            "size_bytes": settings.DB_PATH.stat().st_size if settings.DB_PATH.exists() else 0,
            "modified": datetime.fromtimestamp(settings.DB_PATH.stat().st_mtime).isoformat(timespec="seconds")
            if settings.DB_PATH.exists() else None,
            "counts": counts,
        },
        "storage": {"db": _disk(settings.DB_PATH), "artifacts": _disk(registry.root()),
                    "backups": _disk(settings.BACKUP_DIR)},
        "capabilities": {
            "training": ok, "training_reason": why,
            "tmdb_token": bool(os.getenv("TMDB_BEARER_TOKEN")),
            "movielens": ratings_ingestor.dataset_available(),
        },
        "env": {"artifacts_root": str(registry.root()), "backup_dir": str(settings.BACKUP_DIR),
                "python": platform.python_version(), "platform": platform.platform(terse=True)},
        "jobs": {"busy": jobs.is_busy(), "recent": recent},
    }


# ── DB snapshots ─────────────────────────────────────────────────────
def _backup_into(src_path: Path, dst_path: Path):
    src = sqlite3.connect(str(src_path))
    dst = sqlite3.connect(str(dst_path))
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()


def _snapshot(label: str = "manual") -> dict:
    settings.BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    slug = "".join(c for c in label.lower() if c.isalnum() or c in "-_")[:30] or "manual"
    path = settings.BACKUP_DIR / f"movies-{datetime.now():%Y%m%d-%H%M%S}-{slug}.db"
    _backup_into(settings.DB_PATH, path)
    return {"name": path.name, "size_bytes": path.stat().st_size}


class SnapshotIn(BaseModel):
    label: str = "manual"


class RestoreIn(BaseModel):
    confirm: str


@router.get("/db/snapshots")
def list_snapshots():
    if not settings.BACKUP_DIR.exists():
        return []
    return sorted(
        [{"name": f.name, "size_bytes": f.stat().st_size,
          "created": datetime.fromtimestamp(f.stat().st_mtime).isoformat(timespec="seconds")}
         for f in settings.BACKUP_DIR.glob("*.db")],
        key=lambda s: s["created"], reverse=True)


@router.post("/db/snapshots")
def create_snapshot(body: SnapshotIn):
    return _snapshot(body.label)


def _snapshot_path(name: str) -> Path:
    path = (settings.BACKUP_DIR / name).resolve()
    if path.parent != settings.BACKUP_DIR.resolve() or path.suffix != ".db" or not path.exists():
        raise HTTPException(404, "Snapshot not found")
    return path


@router.delete("/db/snapshots/{name}")
def delete_snapshot(name: str):
    _snapshot_path(name).unlink()
    return {"ok": True}


@router.post("/db/snapshots/{name}/restore")
def restore_snapshot(name: str, body: RestoreIn, request: Request):
    if body.confirm != name:
        raise HTTPException(400, "Type the snapshot name to confirm")
    if jobs.is_busy():
        raise HTTPException(409, "A job is running; wait for it or cancel it first")
    path = _snapshot_path(name)
    safety = _snapshot("pre-restore")
    engine.dispose()
    _backup_into(path, settings.DB_PATH)
    engine.dispose()
    # the catalogue in memory must match the restored rows
    from src.admin.models import promote
    vid = registry.get_active_id()
    reloaded = promote(vid) if vid else None
    return {"restored": name, "safety_snapshot": safety["name"], "reloaded": reloaded}


# ── Data browser ─────────────────────────────────────────────────────
BROWSE = {
    "movies": ("SELECT id, title, release_date, original_language, vote_average, vote_count, popularity, "
               "runtime, collection_id, details_version, ingested_at FROM movies", "title", "popularity DESC"),
    "people": ("SELECT p.id, p.name, p.tmdb_id, "
               "(SELECT COUNT(*) FROM movie_cast c WHERE c.person_id = p.id) AS acting, "
               "(SELECT COUNT(*) FROM movie_directors d WHERE d.person_id = p.id) AS directing, "
               "(SELECT COUNT(*) FROM movie_crew w WHERE w.person_id = p.id) AS crew FROM people p", "p.name", "acting DESC"),
    "companies": ("SELECT c.id, c.name, c.tmdb_id, c.origin_country, "
                  "(SELECT COUNT(*) FROM movie_companies l WHERE l.company_id = c.id) AS movies FROM companies c",
                  "c.name", "movies DESC"),
    "genres": ("SELECT g.id, g.name, (SELECT COUNT(*) FROM movie_genres l WHERE l.genre_id = g.id) AS movies "
               "FROM genres g", "g.name", "movies DESC"),
    "keywords": ("SELECT k.id, k.name, (SELECT COUNT(*) FROM movie_keywords l WHERE l.keyword_id = k.id) AS movies "
                 "FROM keywords k", "k.name", "movies DESC"),
    "collections": ("SELECT c.id, c.name, (SELECT COUNT(*) FROM movies m WHERE m.collection_id = c.id) AS movies "
                    "FROM collections c", "c.name", "movies DESC"),
    "countries": ("SELECT c.id, c.name, (SELECT COUNT(*) FROM movie_countries l WHERE l.country_id = c.id) AS movies "
                  "FROM countries c", "c.name", "movies DESC"),
    "languages": ("SELECT original_language AS code, COUNT(*) AS movies, ROUND(AVG(vote_average), 2) AS avg_rating "
                  "FROM movies GROUP BY original_language", "original_language", "movies DESC"),
    "crew": ("SELECT w.movie_id, m.title, p.name, w.job, w.department FROM movie_crew w "
             "JOIN people p ON p.id = w.person_id JOIN movies m ON m.id = w.movie_id", "p.name", "m.popularity DESC"),
    "ratings": ("SELECT r.movie_id, m.title, COUNT(*) AS ratings, ROUND(AVG(r.rating), 2) AS avg_rating "
                "FROM ratings r JOIN movies m ON m.id = r.movie_id GROUP BY r.movie_id", "m.title", "ratings DESC"),
    "users": ("SELECT id, username, email, is_admin FROM users", "email", "id"),
}


@router.get("/data/{table}")
def browse(table: str, page: int = 1, page_size: int = 50, q: str = ""):
    if table not in BROWSE:
        raise HTTPException(404, f"Unknown table; one of {', '.join(BROWSE)}")
    base, search_col, order = BROWSE[table]
    page_size = max(1, min(page_size, 200))
    params = {}
    sql = base
    if q:
        joiner = " HAVING " if "GROUP BY" in base else (" AND " if " WHERE " in base else " WHERE ")
        sql += f"{joiner}{search_col} LIKE :q"
        params["q"] = f"%{q}%"
    with engine.connect() as conn:
        total = conn.execute(text(f"SELECT COUNT(*) FROM ({sql})"), params).scalar()
        res = conn.execute(text(f"{sql} ORDER BY {order} LIMIT :lim OFFSET :off"),
                           {**params, "lim": page_size, "off": (max(page, 1) - 1) * page_size})
        cols = list(res.keys())
        rows = [list(r) for r in res]
    return {"table": table, "columns": cols, "rows": rows, "total": total, "page": page, "page_size": page_size}


# ── Graph ────────────────────────────────────────────────────────────
@router.get("/graph/views")
def graph_views():
    return [{"id": k, "title": v["title"]} for k, v in graph.VIEWS.items()]


@router.get("/graph/schema")
def graph_schema():
    return graph.schema()


@router.get("/graph/network")
def graph_network(view: str = "actor", limit: int = 80, min_weight: int = 1, language: Optional[str] = None,
                  genre: Optional[str] = None, year_from: Optional[int] = None, year_to: Optional[int] = None,
                  company: Optional[int] = None, job: Optional[str] = None):
    try:
        return graph.network(view, limit, min_weight, language or None, genre or None, year_from, year_to,
                             company, job or None)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/graph/ego")
def graph_ego(type: str, ref: str, limit: int = 25):
    try:
        return graph.ego(type, ref, limit)
    except LookupError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/graph/search")
def graph_search(q: str):
    return graph.search(q) if len(q.strip()) >= 2 else []


# ── Embedding explorer ───────────────────────────────────────────────
@router.get("/embeddings/options")
def embedding_options():
    return embeddings.options()


@router.get("/embeddings/spaces")
def embedding_spaces(version: Optional[str] = None):
    try:
        return embeddings.available_spaces(embeddings._resolve(version))
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/embeddings/projection")
def embedding_projection(space: str = "content", method: str = "pca", version: Optional[str] = None):
    try:
        return embeddings.projection(version, space, method)
    except (ValueError, FileNotFoundError) as e:
        raise HTTPException(400, str(e))


@router.get("/embeddings/neighbours")
def embedding_neighbours(movie_id: int, space: str = "content", version: Optional[str] = None, k: int = 12):
    try:
        return embeddings.neighbours(version, space, movie_id, k)
    except (ValueError, FileNotFoundError) as e:
        raise HTTPException(400, str(e))
