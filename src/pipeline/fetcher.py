import asyncio
import httpx
from src.pipeline.client import TMDBClient
from src.models import SessionLocal, Movie
from src.utils.logger import log, log_warn, log_error
from config.settings import FETCH_PAGE_SIZE


class MovieFetcher:

    def __init__(self, cancel_check=None, progress_cb=None):
        self.client       = TMDBClient()
        self.cancel_check = cancel_check   # callable() -> bool, checked between pages
        self.progress_cb  = progress_cb    # callable(found, wanted)

    def _get_existing_ids(self) -> set:
        session = SessionLocal()
        try:
            ids = {row.id for row in session.query(Movie.id).all()}
            log(f"📂 Existing movies in DB: {len(ids)}")
            return ids
        finally:
            session.close()

    def _update_ratings(self, session, movie_id: int, vote_average: float, popularity: float,
                        vote_count: int = None):
        values = {"vote_average": vote_average, "popularity": popularity}
        if vote_count is not None:
            values["vote_count"] = vote_count
        session.query(Movie).filter(Movie.id == movie_id).update(values)

    async def _fetch_pages(self, params: dict, count: int) -> list:
        pages_needed = (count // FETCH_PAGE_SIZE) + 1
        existing_ids = self._get_existing_ids()

        new_movies = []
        updated    = 0
        seen       = set()

        # Open one session for all rating updates
        session = SessionLocal()

        try:
            async with httpx.AsyncClient(http2=False, timeout=15) as client:
                total_pages = None
                for page in range(1, min(pages_needed, 500) + 1):
                    if len(new_movies) >= count:
                        break
                    if total_pages is not None and page > total_pages:
                        break
                    if self.cancel_check and self.cancel_check():
                        log_warn("  Fetch cancelled")
                        break

                    for attempt in range(3):
                        try:
                            self.client = TMDBClient()
                            data = await self.client.get_discover(client, page, params)
                            total_pages = data.get("total_pages", total_pages)

                            for movie in data.get("results", []):
                                mid = movie["id"]
                                if mid in seen:
                                    continue
                                seen.add(mid)

                                if mid in existing_ids:
                                    self._update_ratings(
                                        session,
                                        mid,
                                        movie.get("vote_average", 0),
                                        movie.get("popularity", 0),
                                        movie.get("vote_count"),
                                    )
                                    updated += 1
                                else:
                                    new_movies.append({
                                        "id":                mid,
                                        "title":             movie.get("title", ""),
                                        "release_date":      movie.get("release_date", ""),
                                        "vote_average":      movie.get("vote_average", 0),
                                        "popularity":        movie.get("popularity", 0),
                                        "vote_count":        movie.get("vote_count"),
                                        "original_language": movie.get("original_language", ""),
                                        "poster_path":       movie.get("poster_path", "")
                                    })

                            log(f"  Page {page:>3} | +{len(new_movies)} new | {updated} ratings updated")
                            if self.progress_cb:
                                self.progress_cb(min(len(new_movies), count), count)
                            break

                        except Exception as e:
                            wait = 2 * (attempt + 1)
                            log_warn(f"  Page {page} failed (attempt {attempt + 1}/3): {e}. Retrying in {wait}s")
                            await asyncio.sleep(wait)

            session.commit()

        except Exception as e:
            session.rollback()
            log_error(f"Fetcher session error: {e}")
            raise
        finally:
            session.close()

        log(f"✅ Fetch done | {len(new_movies)} new movies | {updated} ratings updated")
        return new_movies[:count]

    def fetch(self, params: dict = {}, count: int = 100) -> list:
        log(f"\n🔍 Fetching up to {count} movies from TMDB")
        return asyncio.run(self._fetch_pages(params, count))