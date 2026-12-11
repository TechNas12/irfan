import asyncio
import httpx
from src.pipeline.client import TMDBClient
from src.utils.logger import log, log_warn, log_error
from config.settings import ENRICH_BATCH_SIZE, ENRICH_CONCURRENCY, CREW_JOBS


class MovieEnricher:

    def __init__(self, with_keywords: bool = True, progress_cb=None, cancel_check=None):
        """
        with_keywords : also fetch keywords (the backfill only needs detail + credits)
        progress_cb   : optional callable(done, total) for the admin job runner
        cancel_check  : optional callable() -> bool; True stops before the next batch
        """
        self.client        = TMDBClient()
        self.failed_ids    = []
        self.with_keywords = with_keywords
        self.progress_cb   = progress_cb
        self.cancel_check  = cancel_check

    def _extract_detail(self, data: dict) -> dict:
        return {
            "overview":  data.get("overview", ""),
            "tagline":   data.get("tagline", ""),
            "runtime":   data.get("runtime", 0),
            "genres":    [g["name"] for g in data.get("genres", [])],
            "collection": (
                data["belongs_to_collection"]["name"]
                if data.get("belongs_to_collection") else None
            ),
            "production_countries": [
                c["name"] for c in data.get("production_countries", [])
            ],
            "production_companies": [
                {
                    "tmdb_id":        c.get("id"),
                    "name":           c.get("name"),
                    "logo_path":      c.get("logo_path"),
                    "origin_country": c.get("origin_country") or None,
                }
                for c in data.get("production_companies", []) if c.get("name")
            ],
            "spoken_languages": [
                {"code": l.get("iso_639_1"), "name": l.get("english_name") or l.get("name")}
                for l in data.get("spoken_languages", []) if l.get("iso_639_1")
            ],
        }

    def _extract_credits(self, data: dict) -> dict:
        cast = data.get("cast", [])
        crew = data.get("crew", [])
        director = next((p for p in crew if p.get("job") == "Director"), None)
        kept_crew, seen = [], set()
        for p in crew:
            job = p.get("job")
            if job in CREW_JOBS and (p.get("id"), job) not in seen:
                seen.add((p.get("id"), job))
                kept_crew.append({
                    "name":         p.get("name"),
                    "tmdb_id":      p.get("id"),
                    "job":          job,
                    "department":   p.get("department") or CREW_JOBS[job],
                    "profile_path": p.get("profile_path"),
                })
        return {
            "top_cast": [c["name"] for c in cast[:5]],
            "director": director["name"] if director else None,
            # TMDB ids / photos for the names above, so storage can fill people.tmdb_id
            "people_ids": {
                **{c["name"]: {"tmdb_id": c.get("id"), "profile_path": c.get("profile_path")} for c in cast[:5]},
                **({director["name"]: {"tmdb_id": director.get("id"),
                                        "profile_path": director.get("profile_path")}} if director else {}),
                **{c["name"]: {"tmdb_id": c["tmdb_id"], "profile_path": c["profile_path"]} for c in kept_crew},
            },
            "crew": kept_crew,
        }

    def _extract_keywords(self, data: dict) -> dict:
        return {
            "keywords": [kw["name"] for kw in data.get("keywords", [])]
        }

    async def _enrich_one(
        self,
        movie:     dict,
        client:    httpx.AsyncClient,
        semaphore: asyncio.Semaphore,
        index:     int,
        total:     int
    ) -> dict | None:

        async with semaphore:
            movie_id = movie["id"]

            for attempt in range(3):
                try:
                    calls = [
                        self.client.get_movie_detail(client, movie_id),
                        self.client.get_movie_credits(client, movie_id),
                    ]
                    if self.with_keywords:
                        calls.append(self.client.get_movie_keywords(client, movie_id))
                    detail, credits, *rest = await asyncio.gather(*calls)
                    result = {
                        **movie,
                        **self._extract_detail(detail),
                        **self._extract_credits(credits),
                        **(self._extract_keywords(rest[0]) if rest else {}),
                    }
                    log(f"  [{index:>4}/{total}] ✅ {movie['title']}")
                    return result

                except Exception as e:
                    wait = 2 * (attempt + 1)
                    log_warn(f"  [{movie_id}] Attempt {attempt + 1}/3 failed: {e}. Retrying in {wait}s")
                    await asyncio.sleep(wait)

            log_error(f"  [{movie_id}] '{movie['title']}' permanently failed after 3 attempts")
            self.failed_ids.append(movie_id)
            return None

    async def _enrich_all(self, movies: list) -> list:
        total     = len(movies)
        semaphore = asyncio.Semaphore(ENRICH_CONCURRENCY)
        enriched  = []

        async with httpx.AsyncClient(http2=False, timeout=15) as client:
            tasks = [
                self._enrich_one(movie, client, semaphore, i + 1, total)
                for i, movie in enumerate(movies)
            ]

            for i in range(0, len(tasks), ENRICH_BATCH_SIZE):
                if self.cancel_check and self.cancel_check():
                    log_warn("  Enrichment cancelled")
                    for t in tasks[i:]:
                        t.close()   # never-awaited coroutines
                    break
                batch   = tasks[i:i + ENRICH_BATCH_SIZE]
                results = await asyncio.gather(*batch)
                enriched.extend([r for r in results if r is not None])
                log(f"  💾 Batch {i // ENRICH_BATCH_SIZE + 1} done | {len(enriched)}/{total} enriched")
                if self.progress_cb:
                    self.progress_cb(min(i + ENRICH_BATCH_SIZE, total), total)

        log(f"✅ Enrichment done | {len(enriched)} succeeded | {len(self.failed_ids)} failed")
        return enriched

    def enrich(self, movies: list) -> list:
        if not movies:
            log("⏭️  No new movies to enrich")
            return []
        log(f"\n🎬 Enriching {len(movies)} new movies")
        return asyncio.run(self._enrich_all(movies))