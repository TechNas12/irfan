"""
Mix-and-match ingestion: turn admin "recipes" into TMDB discover queries,
preview them, and run them as background jobs.

A recipe expands into one discover query per selected industry (each industry
is a language + optional origin country), plus one query for the free language
selection. Every expanded query fetches up to `count` NEW films.
"""
import asyncio
from typing import Optional

import httpx
from pydantic import BaseModel, Field

from config.settings import INDUSTRIES
from src.admin.jobs import handler, submit
from src.models import SessionLocal, Movie
from src.utils.logger import log, log_warn

SORTS = {
    "popularity.desc", "vote_average.desc", "vote_count.desc",
    "primary_release_date.desc", "primary_release_date.asc", "revenue.desc",
}


class Ref(BaseModel):
    id: int
    name: str = ""


class Recipe(BaseModel):
    name: str = ""
    industries: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=list)     # ISO 639-1
    countries: list[str] = Field(default_factory=list)     # ISO 3166-1 (origin country)
    genres: list[int] = Field(default_factory=list)        # TMDB genre ids
    genre_mode: str = "any"                                # any | all
    exclude_genres: list[int] = Field(default_factory=list)
    cast: list[Ref] = Field(default_factory=list)          # TMDB person ids
    crew: list[Ref] = Field(default_factory=list)          # directors / writers / composers ...
    people_mode: str = "any"                               # any | all
    companies: list[Ref] = Field(default_factory=list)     # studios
    year_from: Optional[int] = None
    year_to: Optional[int] = None
    min_votes: Optional[int] = None
    min_rating: Optional[float] = None
    max_runtime: Optional[int] = None
    sort: str = "popularity.desc"
    count: int = Field(100, ge=1, le=5000)


def _join(values, mode="any"):
    sep = "," if mode == "all" else "|"
    return sep.join(str(v) for v in values)


def _base_params(r: Recipe) -> dict:
    p = {"sort_by": r.sort if r.sort in SORTS else "popularity.desc", "include_adult": "false"}
    if r.genres:
        p["with_genres"] = _join(r.genres, r.genre_mode)
    if r.exclude_genres:
        p["without_genres"] = _join(r.exclude_genres, "all")
    if r.cast:
        p["with_cast"] = _join([c.id for c in r.cast], r.people_mode)
    if r.crew:
        p["with_crew"] = _join([c.id for c in r.crew], r.people_mode)
    if r.companies:
        p["with_companies"] = _join([c.id for c in r.companies], "any")
    if r.year_from:
        p["primary_release_date.gte"] = f"{r.year_from}-01-01"
    if r.year_to:
        p["primary_release_date.lte"] = f"{r.year_to}-12-31"
    if r.min_votes:
        p["vote_count.gte"] = r.min_votes
    if r.min_rating:
        p["vote_average.gte"] = r.min_rating
    if r.max_runtime:
        p["with_runtime.lte"] = r.max_runtime
    return p


def expand_recipe(r: Recipe) -> list[dict]:
    """-> [{"label", "params", "count"}] — one TMDB discover query each."""
    base = _base_params(r)
    title = r.name or "Recipe"
    queries = []
    for key in r.industries:
        ind = INDUSTRIES.get(key)
        if not ind:
            continue
        params = {**base, "with_original_language": ind["language"]}
        if ind.get("country"):
            params["with_origin_country"] = ind["country"]
        elif r.countries:
            params["with_origin_country"] = _join(r.countries)
        queries.append({"label": f"{title} · {ind['label']}", "params": params, "count": r.count})

    if r.languages or not r.industries:
        params = dict(base)
        if r.languages:
            params["with_original_language"] = _join(r.languages)
        if r.countries:
            params["with_origin_country"] = _join(r.countries)
        suffix = " · " + "/".join(r.languages) if r.languages else ""
        queries.append({"label": f"{title}{suffix}", "params": params, "count": r.count})
    return queries


# ── Preview ──────────────────────────────────────────────────────────
async def preview_recipes(recipes: list[Recipe]) -> list[dict]:
    from src.pipeline.client import TMDBClient
    client = TMDBClient()
    queries = [q for r in recipes for q in expand_recipe(r)]

    async with httpx.AsyncClient(timeout=15) as http:
        pages = await asyncio.gather(
            *[client.get_discover(http, 1, q["params"]) for q in queries],
            return_exceptions=True,
        )

    session = SessionLocal()
    try:
        out = []
        for q, data in zip(queries, pages):
            if isinstance(data, Exception):
                out.append({**q, "error": str(data)})
                continue
            results = data.get("results", [])
            ids = [m["id"] for m in results]
            existing = {mid for (mid,) in session.query(Movie.id).filter(Movie.id.in_(ids)).all()} if ids else set()
            out.append({
                **q,
                "total_results": data.get("total_results", 0),
                "first_page_new": len([i for i in ids if i not in existing]),
                "first_page_existing": len(existing),
                "sample": [
                    {
                        "id": m["id"],
                        "title": m.get("title"),
                        "year": (m.get("release_date") or "")[:4],
                        "poster_path": m.get("poster_path"),
                        "in_db": m["id"] in existing,
                    }
                    for m in results[:12]
                ],
            })
        return out
    finally:
        session.close()


async def lookup(kind: str, q: str) -> list[dict]:
    from src.pipeline.client import TMDBClient
    client = TMDBClient()
    async with httpx.AsyncClient(timeout=15) as http:
        if kind == "companies":
            rows = await client.search_companies(http, q)
            return [{"id": r["id"], "name": r.get("name"), "logo_path": r.get("logo_path"),
                     "origin_country": r.get("origin_country")} for r in rows[:15]]
        rows = await client.search_people(http, q)
        return [{"id": r["id"], "name": r.get("name"), "profile_path": r.get("profile_path"),
                 "department": r.get("known_for_department"),
                 "known_for": [k.get("title") or k.get("name") for k in (r.get("known_for") or [])][:3]}
                for r in rows[:15]]


# ── Jobs ─────────────────────────────────────────────────────────────
@handler("ingest")
def run_ingest(ctx, params: dict):
    from src.pipeline.fetcher import MovieFetcher
    from src.pipeline.enricher import MovieEnricher
    from src.pipeline.storage import MovieStorage
    from src.pipeline import ratings_ingestor

    recipes = [Recipe(**r) for r in params.get("recipes", [])]
    queries = [q for r in recipes for q in expand_recipe(r)]
    if not queries:
        raise ValueError("Nothing to ingest: add at least one recipe")

    summary = []
    total_new = 0
    for qi, q in enumerate(queries):
        ctx.check_cancel()
        span = 1.0 / len(queries)
        base = qi * span
        log(f"\n▶️  [{qi + 1}/{len(queries)}] {q['label']}")
        log(f"   Params: {q['params']}  · up to {q['count']} new films")

        def fetch_progress(found, wanted, base=base, span=span):
            ctx.set_progress(base + span * 0.3 * (found / max(wanted, 1)), f"{q['label']}: fetching")

        def enrich_progress(done, total, base=base, span=span):
            ctx.set_progress(base + span * (0.3 + 0.6 * done / max(total, 1)), f"{q['label']}: enriching {done}/{total}")

        new_movies = MovieFetcher(cancel_check=ctx.cancelled, progress_cb=fetch_progress).fetch(
            params=q["params"], count=q["count"])
        ctx.check_cancel()
        enricher = MovieEnricher(progress_cb=enrich_progress, cancel_check=ctx.cancelled)
        enriched = enricher.enrich(new_movies)
        MovieStorage().save(enriched)
        total_new += len(enriched)
        summary.append({"label": q["label"], "new": len(enriched), "failed": len(enricher.failed_ids)})
        ctx.set_progress(base + span, f"{q['label']}: +{len(enriched)}")

    ratings = None
    if total_new and params.get("sync_ratings", True):
        if ratings_ingestor.dataset_available():
            log("\n🔄 Syncing MovieLens ratings for new movies...")
            ratings_ingestor.ingest()
            ratings = "synced"
        else:
            log_warn("MovieLens dataset not found (MOVIELENS_DIR); ratings not synced")
            ratings = "dataset missing"

    MovieStorage().verify()
    result = {"new_movies": total_new, "queries": summary, "ratings": ratings}

    if params.get("train_after") and total_new and not ctx.cancelled():
        train_params = dict(params.get("train_params") or {})
        train_params.setdefault("label", "after-ingest")
        train_params["promote"] = bool(params.get("promote_after"))
        result["train_job_id"] = submit("train", train_params, ctx.user_id, label="Train after ingest")
        log(f"🧠 Queued training job #{result['train_job_id']}")
    return result


@handler("backfill")
def run_backfill(ctx, params: dict):
    """Fetch companies / crew / spoken languages / person ids for movies stored before they were kept."""
    from src.pipeline.enricher import MovieEnricher
    from src.pipeline.storage import MovieStorage

    limit = int(params.get("limit") or 0)
    chunk = 200
    session = SessionLocal()
    try:
        q = session.query(Movie.id, Movie.title).filter(Movie.details_version.is_(None)).order_by(Movie.popularity.desc())
        rows = q.limit(limit).all() if limit else q.all()
    finally:
        session.close()

    total = len(rows)
    log(f"🧩 Backfilling details for {total} movies")
    done = 0
    storage = MovieStorage()
    for i in range(0, total, chunk):
        ctx.check_cancel()
        batch = [{"id": mid, "title": title} for mid, title in rows[i:i + chunk]]
        enricher = MovieEnricher(with_keywords=False, cancel_check=ctx.cancelled)
        enriched = enricher.enrich(batch)
        done += storage.backfill_details(enriched)
        ctx.set_progress((i + len(batch)) / max(total, 1), f"Backfilled {done}/{total}")
    return {"movies": total, "backfilled": done}
