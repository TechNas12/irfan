import time
from src.models import init_db
from src.pipeline.fetcher import MovieFetcher
from src.pipeline.enricher import MovieEnricher
from src.pipeline.storage import MovieStorage
from src.utils.logger import log, log_warn, log_error
from config.settings import (
    GENRE_IDS, LANGUAGE_CODES, COUNTRY_CODES,
    SORT_OPTIONS, date_today, date_months_ago, date_year_range
)
# Step 6 — sync ratings for any newly added movies
from src.pipeline.ratings_ingestor import ingest as ingest_ratings



# ─────────────────────────────────────────────────────────────
#  CONFIGURE YOUR FETCH HERE
#  Mix and match any params using the maps from config/settings
# ─────────────────────────────────────────────────────────────

# ─────────────────────────────────────────────────────────────
#  EXAMPLE CONFIGS — uncomment any block to use it
# ─────────────────────────────────────────────────────────────

# ── Indian movies from the 90s ────────────────────────────────
# start, end = date_year_range(1990, 1999)
# FETCH_PARAMS = {
#     "with_origin_country":        COUNTRY_CODES["india"],
#     "primary_release_date.gte":   start,
#     "primary_release_date.lte":   end,
#     "sort_by":                    SORT_OPTIONS["popular"],
# }
# FETCH_COUNT = 500

# ── Top rated Korean thrillers ────────────────────────────────
# FETCH_PARAMS = {
#     "with_original_language":  LANGUAGE_CODES["korean"],
#     "with_genres":             GENRE_IDS["thriller"],
#     "vote_average.gte":        7.5,
#     "vote_count.gte":          200,
#     "sort_by":                 SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 200

# ── Recent releases (last 6 months) ───────────────────────────
FETCH_PARAMS = {
    "primary_release_date.gte": date_months_ago(6),
    "primary_release_date.lte": date_today(),
    "sort_by":                  SORT_OPTIONS["newest"],
}
FETCH_COUNT = 300

# ── Amitabh Bachchan movies ───────────────────────────────────
# FETCH_PARAMS = {
#     "with_cast":  10912,
#     "sort_by":    SORT_OPTIONS["popular"],
# }
# FETCH_COUNT = 100

# ── Bollywood action ──────────────────────────────────────────
# FETCH_PARAMS = {
#     "with_original_language":  LANGUAGE_CODES["hindi"],
#     "with_genres":             GENRE_IDS["action"],
#     "sort_by":                 SORT_OPTIONS["popular"],
# }
# FETCH_COUNT = 300

# ── Classic English cinema ────────────────────────────────────
# start, end = date_year_range(1950, 1990)
# FETCH_PARAMS = {
#     "with_original_language":   LANGUAGE_CODES["english"],
#     "primary_release_date.gte": start,
#     "primary_release_date.lte": end,
#     "vote_average.gte":         7.0,
#     "sort_by":                  SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 


# ── Top English films 1960s-1970s (best MovieLens overlap boost) ──
# start, end = date_year_range(1960, 1979)
# FETCH_PARAMS = {
#     "with_original_language":   "en",
#     "primary_release_date.gte": start,
#     "primary_release_date.lte": end,
#     "vote_average.gte":         6.5,
#     "vote_count.gte":           100,
#     "sort_by":                  SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 800

# ── Top English films 1980s-1990s (fill mainstream gap) ──────────
# start, end = date_year_range(1980, 1999)
# FETCH_PARAMS = {
#     "with_original_language":   "en",
#     "primary_release_date.gte": start,
#     "primary_release_date.lte": end,
#     "vote_average.gte":         6.5,
#     "vote_count.gte":           200,
#     "sort_by":                  SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 1000

# ── Top English films 2000s-2010s (modern mainstream) ────────────
# start, end = date_year_range(2000, 2019)
# FETCH_PARAMS = {
#     "with_original_language":   "en",
#     "primary_release_date.gte": start,
#     "primary_release_date.lte": end,
#     "vote_average.gte":         6.5,
#     "vote_count.gte":           300,
#     "sort_by":                  SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 1000

# ── French cinema (strong MovieLens presence) ─────────────────────
# FETCH_PARAMS = {
#     "with_original_language":  "fr",
#     "vote_average.gte":        6.5,
#     "vote_count.gte":          100,
#     "sort_by":                 SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 400

# ── German + Spanish cinema ───────────────────────────────────────
# FETCH_PARAMS = {
#     "with_original_language":  "de",
#     "vote_average.gte":        6.5,
#     "vote_count.gte":          100,
#     "sort_by":                 SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 300

# ── Japanese cinema (you have 263, boost to 500+) ─────────────────
# FETCH_PARAMS = {
#     "with_original_language":  "ja",
#     "vote_average.gte":        6.5,
#     "vote_count.gte":          100,
#     "sort_by":                 SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 400

# ── War films (very thin at 171) ──────────────────────────────────
# FETCH_PARAMS = {
#     "with_genres":      GENRE_IDS["war"],
#     "vote_average.gte": 6.5,
#     "vote_count.gte":   200,
#     "sort_by":          SORT_OPTIONS["top_rated"],
# }
# FETCH_COUNT = 
# # ── S. S. Rajamouli films ─────────────────────────────────────
# FETCH_PARAMS = {
#     "with_crew": 147021,
#     "sort_by":   "popularity.desc",
# }
# FETCH_COUNT = 150


# ─────────────────────────────────────────────────────────────
#  PIPELINE — do not edit below this line

def run():
    start = time.time()

    log("=" * 45)
    log("🚀 Movie Recommender Pipeline")
    log(f"   Fetch count : {FETCH_COUNT}")
    log(f"   Params      : {FETCH_PARAMS}")
    log("=" * 45)

    # Step 1 — ensure DB schema exists
    init_db()
    log("✅ Database ready")

    # Step 2 — fetch new movie IDs from TMDB
    fetcher    = MovieFetcher()
    new_movies = fetcher.fetch(params=FETCH_PARAMS, count=FETCH_COUNT)

    if not new_movies:
        elapsed = round(time.time() - start, 2)
        log(f"\n✅ Nothing new to add — all movies already in database")
        log(f"   Completed in {elapsed}s")
        return

    # Step 3 — enrich each new movie
    enricher = MovieEnricher()
    enriched = enricher.enrich(new_movies)

    # Step 4 — save to database
    storage = MovieStorage()
    storage.save(enriched)

    # Step 5 — verify final state
    storage.verify()

    elapsed = round(time.time() - start, 2)
    log(f"\n🎉 Pipeline complete in {elapsed}s")
    log(f"   New movies added : {len(enriched)}")
    log(f"   Failed           : {len(enricher.failed_ids)}")
    if enricher.failed_ids:
        log_warn(f"   Failed IDs       : {enricher.failed_ids}")
    # Step 6
    log("\n🔄 Syncing MovieLens ratings for new movies...")
    ingest_ratings()


if __name__ == "__main__":
    run()