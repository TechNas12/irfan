"""
Fills movies.vote_count from TMDB for movies that don't have it yet.

    python backfill_vote_counts.py

Only vote_count is written; vote_average and popularity are left as they are
so the trained feature matrix stays consistent. Safe to re-run: it only
touches rows where vote_count is NULL.
"""
import asyncio
from time import perf_counter

import httpx

from src.models import SessionLocal, Movie, ensure_columns
from src.pipeline.client import TMDBClient

CONCURRENCY = 20     # parallel requests (TMDB allows roughly 40-50/s)
COMMIT_EVERY = 200


async def fetch_counts(ids: list) -> dict:
    client = TMDBClient()
    sem = asyncio.Semaphore(CONCURRENCY)
    counts, failed = {}, []

    async def one(http, mid):
        async with sem:
            try:
                data = await client.get_movie_detail(http, mid)
                counts[mid] = int(data.get("vote_count") or 0)
            except Exception as e:
                failed.append((mid, str(e)))

    async with httpx.AsyncClient(http2=False, timeout=15) as http:
        for start in range(0, len(ids), COMMIT_EVERY):
            chunk = ids[start:start + COMMIT_EVERY]
            await asyncio.gather(*(one(http, m) for m in chunk))
            print(f"  📦 Fetched {min(start + COMMIT_EVERY, len(ids))}/{len(ids)} | {len(failed)} failed")

    for mid, err in failed[:10]:
        print(f"  ❌ {mid}: {err}")
    return counts


def backfill():
    ensure_columns()
    session = SessionLocal()
    try:
        ids = [m for (m,) in session.query(Movie.id).filter(Movie.vote_count.is_(None)).all()]
        if not ids:
            print("✅ Every movie already has a vote_count")
            return
        print(f"🎬 {len(ids)} movies missing vote_count, fetching from TMDB...")

        counts = asyncio.run(fetch_counts(ids))
        for mid, vc in counts.items():
            session.query(Movie).filter(Movie.id == mid).update({"vote_count": vc})
        session.commit()
        print(f"✅ Updated {len(counts)} of {len(ids)} movies")
    finally:
        session.close()


if __name__ == "__main__":
    start = perf_counter()
    backfill()
    print(f"⏱️  Total time: {perf_counter() - start:.1f}s")
