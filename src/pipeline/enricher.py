import asyncio
import httpx
from src.pipeline.client import TMDBClient
from src.utils.logger import log, log_warn, log_error
from config.settings import ENRICH_BATCH_SIZE, ENRICH_CONCURRENCY


class MovieEnricher:

    def __init__(self):
        self.client     = TMDBClient()
        self.failed_ids = []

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
            ]
        }

    def _extract_credits(self, data: dict) -> dict:
        cast = data.get("cast", [])
        crew = data.get("crew", [])
        return {
            "top_cast": [c["name"] for c in cast[:5]],
            "director": next(
                (p["name"] for p in crew if p.get("job") == "Director"),
                None
            )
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
                    detail, credits, keywords = await asyncio.gather(
                        self.client.get_movie_detail(client, movie_id),
                        self.client.get_movie_credits(client, movie_id),
                        self.client.get_movie_keywords(client, movie_id)
                    )
                    result = {
                        **movie,
                        **self._extract_detail(detail),
                        **self._extract_credits(credits),
                        **self._extract_keywords(keywords)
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
                batch   = tasks[i:i + ENRICH_BATCH_SIZE]
                results = await asyncio.gather(*batch)
                enriched.extend([r for r in results if r is not None])
                log(f"  💾 Batch {i // ENRICH_BATCH_SIZE + 1} done | {len(enriched)}/{total} enriched")

        log(f"✅ Enrichment done | {len(enriched)} succeeded | {len(self.failed_ids)} failed")
        return enriched

    def enrich(self, movies: list) -> list:
        if not movies:
            log("⏭️  No new movies to enrich")
            return []
        log(f"\n🎬 Enriching {len(movies)} new movies")
        return asyncio.run(self._enrich_all(movies))