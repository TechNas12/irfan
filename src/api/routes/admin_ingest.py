"""Admin console: ingestion menu (recipes, preview, run, backfill, presets, TMDB lookups)."""
import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from config.settings import INDUSTRIES, GENRE_IDS, LANGUAGE_CODES, COUNTRY_CODES
from src.admin import ingest, jobs
from src.api.auth import require_admin
from src.models import SessionLocal, IngestionPreset, User

router = APIRouter(prefix="/admin/ingest", tags=["Admin"], dependencies=[Depends(require_admin)])

TMDB_GENRES = {
    28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary",
    18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music",
    9648: "Mystery", 10749: "Romance", 878: "Science Fiction", 10770: "TV Movie", 53: "Thriller",
    10752: "War", 37: "Western",
}


class RecipesIn(BaseModel):
    recipes: list[ingest.Recipe] = Field(..., min_length=1)


class RunIn(RecipesIn):
    sync_ratings: bool = True
    train_after: bool = False
    promote_after: bool = False
    train_params: dict = Field(default_factory=dict)
    label: str = ""


class BackfillIn(BaseModel):
    limit: int = Field(0, ge=0)       # 0 = every movie still missing details


class PresetIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    recipes: list[ingest.Recipe]


def _tmdb_error(e: Exception):
    if isinstance(e, ValueError) and "TMDB_BEARER_TOKEN" in str(e):
        raise HTTPException(503, "TMDB_BEARER_TOKEN is not configured on the server")
    raise HTTPException(502, f"TMDB request failed: {e}")


@router.get("/options")
def options():
    return {
        "industries": [{"key": k, **v} for k, v in INDUSTRIES.items()],
        "languages": [{"code": c, "name": n.title()} for n, c in LANGUAGE_CODES.items()],
        "countries": [{"code": c, "name": n.replace("_", " ").title()} for n, c in COUNTRY_CODES.items()]
        + [{"code": c, "name": n} for c, n in [("CN", "China"), ("HK", "Hong Kong"), ("CA", "Canada"),
                                                ("AU", "Australia"), ("MX", "Mexico"), ("BR", "Brazil")]],
        "genres": [{"id": i, "name": n} for i, n in TMDB_GENRES.items()],
        "sorts": sorted(ingest.SORTS),
    }


@router.post("/expand")
def expand(body: RecipesIn):
    return [q for r in body.recipes for q in ingest.expand_recipe(r)]


@router.post("/preview")
async def preview(body: RecipesIn):
    try:
        return await ingest.preview_recipes(body.recipes)
    except Exception as e:  # noqa: BLE001
        _tmdb_error(e)


@router.get("/lookup/{kind}")
async def lookup(kind: str, q: str):
    if kind not in ("people", "companies"):
        raise HTTPException(404, "kind must be people or companies")
    if len(q.strip()) < 2:
        return []
    try:
        return await ingest.lookup(kind, q.strip())
    except Exception as e:  # noqa: BLE001
        _tmdb_error(e)


@router.post("/run")
def run(body: RunIn, me: User = Depends(require_admin)):
    params = body.model_dump()
    label = body.label or ", ".join(r.name or "recipe" for r in body.recipes)[:120]
    return {"job_id": jobs.submit("ingest", params, me.id, label=label)}


@router.post("/backfill")
def backfill(body: BackfillIn, me: User = Depends(require_admin)):
    return {"job_id": jobs.submit("backfill", body.model_dump(), me.id,
                                  label=f"Backfill details ({body.limit or 'all'})")}


@router.get("/presets")
def list_presets():
    session = SessionLocal()
    try:
        return [{"id": p.id, "name": p.name, "recipes": json.loads(p.recipes),
                 "created_at": p.created_at.isoformat() if p.created_at else None}
                for p in session.query(IngestionPreset).order_by(IngestionPreset.name).all()]
    finally:
        session.close()


@router.put("/presets")
def save_preset(body: PresetIn, me: User = Depends(require_admin)):
    session = SessionLocal()
    try:
        p = session.query(IngestionPreset).filter_by(name=body.name).first() or IngestionPreset(name=body.name, created_by=me.id)
        p.recipes = json.dumps([r.model_dump() for r in body.recipes])
        session.add(p)
        session.commit()
        return {"id": p.id, "name": p.name}
    finally:
        session.close()


@router.delete("/presets/{preset_id}")
def delete_preset(preset_id: int):
    session = SessionLocal()
    try:
        p = session.get(IngestionPreset, preset_id)
        if not p:
            raise HTTPException(404, "Preset not found")
        session.delete(p)
        session.commit()
        return {"ok": True}
    finally:
        session.close()
